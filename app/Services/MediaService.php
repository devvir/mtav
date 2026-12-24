<?php

namespace App\Services;

use App\Enums\MediaCategory;
use App\Enums\NotificationType;
use App\Events\ProjectChanged;
use App\Jobs\PreviewMedia;
use App\Models\Media;
use App\Models\Project;
use App\Models\User;
use FFMpeg\FFProbe;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Stores files shared in a project on the private media disk.
 */
class MediaService
{
    /**
     * Accepted types, by category. SVG is deliberately absent (it can carry scripts).
     */
    public const MIME_TYPES = [
        'image' => ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        'video' => ['video/mp4', 'video/webm', 'video/quicktime'],
        // audio/x-m4a: what phones' voice memos are reported as
        'audio'    => ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
        'document' => [
            'application/pdf',
            'text/plain',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'application/vnd.oasis.opendocument.text',
            'application/vnd.oasis.opendocument.spreadsheet',
        ],
    ];

    /**
     * The most pixels an image may have: a small file can claim many more, and opening it
     * (its preview) would take more memory than the server has
     */
    public const MAX_MEGAPIXELS = 50;

    public function __construct(private MediaThumbnailService $thumbnails, private NotificationService $notifications)
    {
    }

    /** Whether a file is an image of more pixels than can be opened (unknown: not one) */
    public static function tooManyPixels(string $path): bool
    {
        $size = @getimagesize($path);

        return $size && $size[0] * $size[1] > self::MAX_MEGAPIXELS * 1_000_000;
    }

    /** The largest file a project takes: its limit, within what PHP accepts at all */
    public static function maxFileKb(Project $project): int
    {
        $limit = 1024 * ($project->limit('media_file_mb') ?? config('limits.media_file_max_mb'));

        return (int) min($limit, UploadedFile::getMaxFilesize() / 1024);
    }

    /** The most one share may carry, all its files together (PHP's request limit, less room for the rest) */
    public static function maxBatchKb(): int
    {
        $post = (string) ini_get('post_max_size');
        $bytes = (int) $post * match (strtoupper(substr($post, -1))) {
            'G'     => 1024 ** 3,
            'M'     => 1024 ** 2,
            'K'     => 1024,
            default => 1,
        };

        return (int) max(1024, $bytes / 1024 - 1024);
    }

    /**
     * @param array<UploadedFile> $files
     *
     * @return array<Media>
     *
     * @throws ValidationException when the project's storage would be exceeded
     */
    public function store(Project $project, User $owner, array $files, string $description): array
    {
        $this->ensureStorageAvailable($project, $files);

        $stored = [];

        try {
            foreach ($files as $file) {
                $stored[] = $this->storeOne($project, $owner, $file, $description);
            }

            // Shares at the same moment each passed the check above: with all of them in, it holds or they go
            $this->ensureStorageAvailable($project, []);
        } catch (Throwable $failure) {
            // A share goes in whole or not at all: trying again leaves no copies
            foreach ($stored as $media) {
                $this->erase($media);
            }

            throw $failure;
        }

        // In whole: what opening each file tells, later
        foreach ($stored as $media) {
            $media->isVisual() && PreviewMedia::dispatch($media->id);
        }

        // A single document or recording leads to the files; anything else, to the gallery
        $alone = count($stored) === 1 && ! $stored[0]->isVisual() ? ['category' => MediaCategory::FILES->value] : [];
        $this->notifications->bundle($project, NotificationType::FILES_ADDED, $owner, route('media.index', ['project' => $project->id, ...$alone]), count($stored));

        return $stored;
    }

    /**
     * What opening a photo or video tells: its preview, and its size. Saved only if the file
     * is still there by then (removed for good meanwhile, its preview goes with it).
     */
    public function preview(Media $media): void
    {
        $file = Storage::disk(Media::DISK)->path($media->path);
        $read = [...$this->dimensions($file, $media->mime_type), 'thumbnail' => $this->thumbnails->generate($media)];

        if (! Media::withTrashed()->whereKey($media->id)->exists()) {
            $read['thumbnail'] && Storage::disk(Media::DISK)->delete($read['thumbnail']);

            return;
        }

        // Not a change anyone made (nothing for the activity log), but one every page open on the
        // files shows, the sharer's too
        $media->forceFill($read)->saveQuietly();
        rescue(fn () => ProjectChanged::dispatch($media->project_id, 'media', 'updated', $media->id));
    }

    /** What a project's files take up, the archived among them: they stay stored, to be restored whole */
    public static function bytesUsed(Project $project): int
    {
        return (int) $project->media()->withTrashed()->sum('file_size');
    }

    public function delete(Media $media): void
    {
        // Kept, it keeps its file: an archived file is restored whole
        if ($media->worthKeeping()) {
            $media->delete();

            return;
        }

        $this->erase($media);
    }

    public static function categoryOf(string $mimeType): ?MediaCategory
    {
        foreach (self::MIME_TYPES as $category => $types) {
            if (in_array($mimeType, $types)) {
                return MediaCategory::from($category);
            }
        }

        return null;
    }

    private function erase(Media $media): void
    {
        Storage::disk(Media::DISK)->delete(array_filter([$media->path, $media->thumbnail]));

        $media->forceDelete();
    }

    private function storeOne(Project $project, User $owner, UploadedFile $file, string $description): Media
    {
        $mimeType = $file->getMimeType();
        $extension = $file->guessExtension() ?: 'bin';

        $path = $file->storeAs("projects/{$project->id}", Str::uuid() . ".{$extension}", Media::DISK);

        $media = new Media([
            'project_id'  => $project->id,
            'owner_id'    => $owner->id,
            'category'    => self::categoryOf($mimeType),
            'path'        => $path,
            'description' => $description,
            'mime_type'   => $mimeType,
            'file_size'   => $file->getSize(),
        ]);
        $media->save();

        return $media;
    }

    private function ensureStorageAvailable(Project $project, array $files): void
    {
        $quotaMb = $project->limit('media_storage_mb');

        if ($quotaMb === null) {
            return;
        }

        $used = self::bytesUsed($project);
        $incoming = array_sum(array_map(fn (UploadedFile $file) => $file->getSize(), $files));

        if ($used + $incoming > $quotaMb * 1024 * 1024) {
            throw ValidationException::withMessages([
                'files' => __('validation.limit_storage', ['max' => $quotaMb]),
            ]);
        }
    }

    /**
     * @return array{width?: int, height?: int}
     */
    private function dimensions(string $path, string $mimeType): array
    {
        try {
            if (str_starts_with($mimeType, 'image/') && ($size = @getimagesize($path))) {
                return ['width' => $size[0], 'height' => $size[1]];
            }

            if (str_starts_with($mimeType, 'video/')) {
                $stream = FFProbe::create()->streams($path)->videos()->first();

                return $stream ? ['width' => $stream->get('width'), 'height' => $stream->get('height')] : [];
            }
        } catch (Throwable $_) {
            /** Dimensions are a nicety: a file whose size cannot be read is still accepted */
        }

        return [];
    }
}
