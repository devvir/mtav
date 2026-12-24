<?php

use App\Enums\MediaCategory;
use App\Models\Media;
use App\Services\ArchiveService;
use App\Services\MediaService;
use App\Events\ProjectChanged;
use App\Http\Requests\MediaRequest;
use App\Jobs\PreviewMedia;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Anyone in a project shares images, videos, audio and documents with the rest of it.
 * A published file cannot be replaced: its owner may edit the description or remove it,
 * and admins may remove any file.
 */

beforeEach(function () {
    Storage::fake(Media::DISK);

    $this->project = aProject();
    $this->admin = anAdminOf($this->project);
    $this->member = aMemberOf(aFamily($this->project));
});

function upload($test, $user, UploadedFile ...$files)
{
    return $test->as($user, $test->project)->post(route('media.store'), [
        'description' => 'Building site, week 12',
        'files'       => $files,
    ]);
}

it('lets a member share an image with the project gallery', function () {
    upload($this, $this->member, UploadedFile::fake()->image('site.jpg', 800, 600))
        ->assertSessionHasNoErrors();

    $media = $this->project->media()->sole();

    expect($media)
        ->category->toBe(MediaCategory::IMAGE)
        ->owner_id->toBe($this->member->id)
        ->description->toBe('Building site, week 12');

    $this->as($this->admin, $this->project)->get(route('media.show', $media))
        ->assertRedirect(route('media.index', ['file' => $media->id]));

    expect($this->get(route('media.index', ['file' => $media->id]))->inertiaProps('file.id'))->toBe($media->id);
});

it('files a PDF under documents', function () {
    upload($this, $this->member, UploadedFile::fake()->create('minutes.pdf', 100, 'application/pdf'))
        ->assertSessionHasNoErrors();

    expect($this->project->media()->sole()->category)->toBe(MediaCategory::DOCUMENT);
});

it('files a phone\'s voice memo under audio', function () {
    upload($this, $this->member, UploadedFile::fake()->create('memo.m4a', 300, 'audio/x-m4a'))
        ->assertSessionHasNoErrors();

    expect($this->project->media()->sole()->category)->toBe(MediaCategory::AUDIO);
});

it('lists recordings with the documents, as the project\'s records, and the gallery with photos and videos only', function () {
    $media = fn ($category, $mime) => Media::factory()->create(['project_id' => $this->project->id, 'category' => $category, 'mime_type' => $mime]);
    $photo = $media(MediaCategory::IMAGE, 'image/jpeg');
    $video = $media(MediaCategory::VIDEO, 'video/mp4');
    $recording = $media(MediaCategory::AUDIO, 'audio/mpeg');
    $minutes = $media(MediaCategory::DOCUMENT, 'application/pdf');
    $this->as($this->member, $this->project);

    $listed = fn (array $query) => collect($this->get(route('media.index', $query))->inertiaProps('media.data'))->pluck('id')->sort()->values()->all();

    expect($listed([]))->toBe([$photo->id, $video->id])
        ->and($listed(['category' => 'files']))->toBe([$recording->id, $minutes->id]);

    // A recording shared alone, or removed, leads back to the files
    upload($this, $this->member, UploadedFile::fake()->create('memo.m4a', 300, 'audio/x-m4a'))
        ->assertRedirect(route('media.index', ['category' => 'files']));
    $this->delete(route('media.destroy', $recording))->assertRedirect(route('media.index', ['category' => 'files']));
});

it('shares several files at once', function () {
    upload(
        $this,
        $this->member,
        UploadedFile::fake()->image('one.jpg'),
        UploadedFile::fake()->image('two.png'),
    )->assertSessionHasNoErrors();

    expect($this->project->media()->count())->toBe(2);
});

it('rejects executable files', function () {
    upload($this, $this->member, UploadedFile::fake()->create('setup.exe', 10, 'application/x-msdownload'))
        ->assertSessionHasErrors();

    expect($this->project->media()->exists())->toBeFalse();
});

it('rejects SVG images, which can carry scripts', function () {
    $svg = UploadedFile::fake()->createWithContent(
        'logo.svg',
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    );

    upload($this, $this->member, $svg)->assertSessionHasErrors();

    expect($this->project->media()->exists())->toBeFalse();
});

describe('A file that says it is something else', function () {
    it('is refused for what its bytes are', function (string $bytes, string $name, string $type) {
        upload($this, $this->member, anUpload($bytes, $name, $type))->assertSessionHasErrors('files.0');

        expect($this->project->media()->exists())->toBeFalse()
            ->and(Storage::disk(Media::DISK)->allFiles())->toBe([]);
    })->with([
        'a script as a photo'     => ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'photo.jpg', 'image/jpeg'],
        'a web page as a photo'   => ['<!doctype html><html><body><script>alert(1)</script></body></html>', 'photo.png', 'image/png'],
        'a program as a document' => ["MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xFF\xFF\x00\x00" . str_repeat("\x00", 64) . 'PE', 'minutes.pdf', 'application/pdf'],
    ]);

    it('is kept as what its bytes are, whatever it claimed', function () {
        ob_start();
        imagepng(imagecreatetruecolor(8, 8));

        upload($this, $this->member, anUpload(ob_get_clean(), 'photo.jpg', 'image/jpeg'))->assertSessionHasNoErrors();

        $media = $this->project->media()->sole();
        expect($media)->mime_type->toBe('image/png')->category->toBe(MediaCategory::IMAGE)
            ->and($media->path)->toEndWith('.png');
    });
});

it('lets the owner edit the description, and nobody else', function () {
    $media = Media::factory()->create(['project_id' => $this->project->id, 'owner_id' => $this->member->id]);
    $neighbour = aMemberOf(aFamily($this->project));

    $this->as($this->member, $this->project)
        ->put(route('media.update', $media), ['description' => 'Better description'])
        ->assertSessionHasNoErrors();

    expect($this->as($neighbour, $this->project)
        ->put(route('media.update', $media), ['description' => 'Vandalised']))->toBeDenied();

    expect($media->fresh()->description)->toBe('Better description');
});

it('lets the owner and admins remove a file, and nobody else', function () {
    $mine = Media::factory()->create(['project_id' => $this->project->id, 'owner_id' => $this->member->id]);
    $theirs = Media::factory()->create(['project_id' => $this->project->id, 'owner_id' => $this->member->id]);
    $neighbour = aMemberOf(aFamily($this->project));

    expect($this->as($neighbour, $this->project)->delete(route('media.destroy', $mine)))->toBeDenied();
    expect(Media::find($mine->id))->not->toBeNull();

    $this->as($this->member, $this->project)->delete(route('media.destroy', $mine));
    $this->as($this->admin, $this->project)->delete(route('media.destroy', $theirs));

    expect(Media::find($mine->id))->toBeNull()
        ->and(Media::find($theirs->id))->toBeNull();
});

it('keeps a project\'s files away from other projects and from guests', function () {
    upload($this, $this->member, UploadedFile::fake()->image('site.jpg'));
    $media = $this->project->media()->sole();
    $outsider = aMemberOf(aFamily(aProject()));

    $this->as($this->member, $this->project)->get(route('media.file', $media))->assertOk();

    expect($this->as($outsider)->get(route('media.show', [$this->project, $media])))->toBeDenied()
        ->and($this->as($outsider)->get(route('media.file', [$this->project, $media])))->toBeDenied();

    auth()->logout();
    $this->get(route('media.file', [$this->project, $media]))->assertRedirect(route('login'));
});

it('has a thumbnail asked for each time, so a cache never shows it to someone it is no longer for', function () {
    $media = Media::factory()->create(['project_id' => $this->project->id, 'thumbnail' => 'projects/0/a.thumb.jpg']);
    Storage::disk(Media::DISK)->put('projects/0/a.thumb.jpg', 'jpeg');
    $member = $this->as($this->member, $this->project);

    $shown = $member->get(route('media.thumbnail', $media))->assertOk();
    expect($shown->headers->get('Cache-Control'))->toContain('no-cache')
        ->and($shown->headers->get('ETag'))->not->toBeEmpty();

    // Unchanged since: said in a word, without the picture again
    $member->get(route('media.thumbnail', $media), ['If-None-Match' => $shown->headers->get('ETag')])
        ->assertStatus(304);

    $media->delete();
    $member->get(route('media.thumbnail', $media), ['If-None-Match' => $shown->headers->get('ETag')])
        ->assertNotFound();
});

it('has a file asked for each time too, so a cache never hands it to someone it is no longer for', function () {
    $media = Media::factory()->create(['project_id' => $this->project->id, 'path' => 'projects/0/a.pdf', 'mime_type' => 'application/pdf']);
    Storage::disk(Media::DISK)->put('projects/0/a.pdf', '%PDF-1.4');
    $member = $this->as($this->member, $this->project);

    $shown = $member->get(route('media.file', $media))->assertOk();
    expect($shown->headers->get('Cache-Control'))->toContain('no-cache')->not->toContain('max-age')
        ->and($shown->headers->get('ETag'))->not->toBeEmpty();

    $member->get(route('media.file', $media), ['If-None-Match' => $shown->headers->get('ETag')])
        ->assertStatus(304);

    $media->delete();
    $member->get(route('media.file', $media), ['If-None-Match' => $shown->headers->get('ETag')])
        ->assertNotFound();
});

it('shows a PDF or a recording where it opens, sandboxed but for a PDF (Chrome shows no sandboxed PDF)', function (string $path, string $type, ?string $policy) {
    $media = Media::factory()->create(['project_id' => $this->project->id, 'path' => $path, 'mime_type' => $type, 'thumbnail' => 'projects/0/a.thumb.jpg']);
    Storage::disk(Media::DISK)->put($path, 'content');
    Storage::disk(Media::DISK)->put('projects/0/a.thumb.jpg', 'jpeg');
    $member = $this->as($this->member, $this->project);

    $file = $member->get(route('media.file', $media))->assertOk();

    expect($file->headers->get('Content-Disposition'))->toStartWith('inline')
        ->and($file->headers->get('Content-Security-Policy'))->toBe($policy)
        ->and($member->get(route('media.thumbnail', $media))->headers->get('Content-Security-Policy'))->toBe('sandbox');
})->with([
    'a PDF'       => ['projects/0/a.pdf', 'application/pdf', null],
    'a recording' => ['projects/0/a.mp3', 'audio/mpeg', 'sandbox'],
]);

it('limits the storage of an unapproved project', function () {
    config()->set('limits.unapproved.media_storage_mb', 1);
    $project = anUnapprovedProject();
    $this->project = $project;
    $admin = $project->admins()->first();

    upload($this, $admin, UploadedFile::fake()->image('big.jpg')->size(800))->assertSessionHasNoErrors();
    upload($this, $admin, UploadedFile::fake()->image('more.jpg')->size(800))->assertSessionHasErrors('files');

    expect($project->media()->count())->toBe(1);
});

describe('The storage of an unapproved project', function () {
    beforeEach(function () {
        config()->set('limits.unapproved.media_storage_mb', 1);
        $this->project = anUnapprovedProject();
        $this->owner = $this->project->admins()->first();
        upload($this, $this->owner, UploadedFile::fake()->image('big.jpg')->size(800))->assertSessionHasNoErrors();
    });

    it('counts archived files, which stay stored', function () {
        $this->travel(61)->minutes();
        $this->as($this->owner, $this->project)->delete(route('media.destroy', $this->project->media()->sole()));

        expect($this->project->media()->withTrashed()->sole()->trashed())->toBeTrue();
        upload($this, $this->owner, UploadedFile::fake()->image('more.jpg')->size(800))->assertSessionHasErrors('files');
        expect($this->as($this->owner, $this->project)->get(route('media.index'))->inertiaProps('storage.used_mb'))->toEqual(0.8)
            ->and(Storage::disk(Media::DISK)->allFiles())->toHaveCount(2); // the file and its preview
    });

    it('frees what is removed for good, within the hour', function () {
        $this->as($this->owner, $this->project)->delete(route('media.destroy', $this->project->media()->sole()));

        upload($this, $this->owner, UploadedFile::fake()->image('more.jpg')->size(800))->assertSessionHasNoErrors();
        expect($this->project->media()->count())->toBe(1);
    });

    it('never goes over by restoring', function () {
        $this->travel(61)->minutes();
        $media = $this->project->media()->sole();
        $this->as($this->owner, $this->project)->delete(route('media.destroy', $media));
        $used = MediaService::bytesUsed($this->project);

        app(ArchiveService::class)->restore($this->project, 'gallery', $media->id);

        expect(MediaService::bytesUsed($this->project))->toBe($used)
            ->and($this->project->media()->count())->toBe(1);
    });

    it('holds with shares at the same moment: over the limit, the later share goes whole', function () {
        // Another share lands once this one has passed its check
        Media::creating(function (Media $media) {
            static $once = false;
            if (! $once) {
                $once = true;
                Media::withoutEvents(fn () => Media::factory()->create(['project_id' => $this->project->id, 'owner_id' => $this->owner->id, 'file_size' => 150 * 1024]));
            }
        });

        upload($this, $this->owner, UploadedFile::fake()->image('more.jpg')->size(100))->assertSessionHasErrors('files');

        expect($this->project->media()->where('file_size', 100 * 1024)->count())->toBe(0)
            ->and(Storage::disk(Media::DISK)->allFiles())->toHaveCount(2); // the first file's, nothing of this share
    });
});

it('stores a share whole or not at all', function () {
    // The second file's row fails to go in, its bytes already stored
    $rows = 0;
    Media::creating(function () use (&$rows) {
        if (++$rows === 2) {
            throw new RuntimeException('Out of disk');
        }
    });
    $this->withoutExceptionHandling();

    expect(fn () => upload($this, $this->member, UploadedFile::fake()->image('a.jpg'), UploadedFile::fake()->image('b.jpg')))
        ->toThrow(RuntimeException::class);

    expect($this->project->media()->withTrashed()->count())->toBe(0)
        ->and(Storage::disk(Media::DISK)->allFiles())->toHaveCount(1); // the one that failed, found by no row
});

it('finds what is searched for as typed, a % or a _ meaning itself', function () {
    Media::factory()->create(['project_id' => $this->project->id, 'owner_id' => $this->member->id, 'description' => 'Up 50% in May']);
    Media::factory()->create(['project_id' => $this->project->id, 'owner_id' => $this->member->id, 'description' => 'Up 50 points']);
    $found = fn (string $q) => collect($this->as($this->member, $this->project)->get(route('media.index', ['q' => $q]))->inertiaProps('media.data'))->pluck('description')->all();

    expect($found('50%'))->toBe(['Up 50% in May'])
        ->and($found('50'))->toHaveCount(2);
});

it('takes a list of searches as no search', function () {
    $this->as($this->member, $this->project)->get(route('media.index', ['q' => ['x']]))->assertOk();
    $this->as($this->member, $this->project)->get(route('forum.index', ['q' => ['x']]))->assertOk();
});

it('limits the file size of an unapproved project', function () {
    config()->set('limits.unapproved.media_file_mb', 1);
    $project = anUnapprovedProject();
    $this->project = $project;

    upload($this, $project->admins()->first(), UploadedFile::fake()->image('big.jpg')->size(1500))
        ->assertSessionHasErrors('files.0');
});

it('moves from photo to photo past the page they are listed on', function () {
    // 30 photos, a minute apart: the list shows 24 a page, newest first
    $photos = collect(range(1, 30))->map(fn ($minute) => Media::factory()->for($this->project)->create([
        'owner_id' => $this->member->id, 'created_at' => now()->subMinutes(100 - $minute),
    ]))->reverse()->values();

    $this->as($this->member, $this->project);
    $carousel = $this->get(route('media.index', ['file' => $photos[23]->id]))->inertiaProps('carousel');

    expect($carousel)->toBe(['position' => 24, 'count' => 30, 'previous' => $photos[22]->id, 'next' => $photos[24]->id]);
});

it('says so when a share is more than one request may carry', function () {
    $this->as($this->member, $this->project)
        ->from(route('media.index'))
        ->call('POST', route('media.store'), server: ['CONTENT_LENGTH' => 10 ** 12])
        ->assertRedirect(route('media.index'))
        ->assertSessionHas('error', __('flash.upload_too_large'));
});

it('refuses an image of more pixels than can be opened, small as its file is', function () {
    upload($this, $this->member, aPixelBomb())->assertSessionHasErrors('files.0');

    expect(Media::count())->toBe(0);
});

it('gives each stored file its own address, never one a cache could answer with another file of that number', function () {
    $media = Media::factory()->create(['project_id' => $this->project->id, 'thumbnail' => 'projects/0/a.thumb.jpg']);
    $before = (new App\Http\Resources\MediaResource($media))->resolve();

    // Data started over: the same number, another file
    $media->update(['path' => 'projects/0/another.jpg', 'thumbnail' => 'projects/0/another.thumb.jpg']);
    $after = (new App\Http\Resources\MediaResource($media->fresh()))->resolve();

    expect($after['url'])->not->toBe($before['url'])
        ->and($after['thumbnail'])->not->toBe($before['thumbnail']);

    // Either address still serves the file
    Storage::disk(Media::DISK)->put('projects/0/another.jpg', 'jpeg');
    $this->as($this->member, $this->project)->get($after['url'])->assertOk();
});

describe('A share', function () {
    $documents = fn (int $count) => array_map(fn ($n) => UploadedFile::fake()->create("minutes-{$n}.pdf", 1, 'application/pdf'), range(1, $count));

    it('carries as many files as a share may, and refuses one more', function () use ($documents) {
        upload($this, $this->member, ...$documents(MediaRequest::MAX_FILES))->assertSessionHasNoErrors();
        upload($this, $this->member, ...$documents(MediaRequest::MAX_FILES + 1))->assertSessionHasErrors('files');

        expect($this->project->media()->count())->toBe(MediaRequest::MAX_FILES);
    });

    it('goes up a few times a minute, then waits', function () use ($documents) {
        foreach (range(1, 10) as $_) {
            upload($this, $this->member, ...$documents(1))->assertSessionHasNoErrors();
        }

        upload($this, $this->member, ...$documents(1))->assertSessionHas('error', __('flash.too_many_attempts'));
        expect($this->project->media()->count())->toBe(10);
    });
});

describe('A photo\'s or video\'s preview', function () {
    it('is made after the share, keeping nobody waiting: until then the file has none', function () {
        Queue::fake();

        upload($this, $this->member, UploadedFile::fake()->image('site.jpg', 800, 600), UploadedFile::fake()->create('minutes.pdf', 1, 'application/pdf'))
            ->assertSessionHasNoErrors();

        $photo = $this->project->media()->where('category', MediaCategory::IMAGE)->sole();
        expect($photo->thumbnail)->toBeNull()->and($photo->width)->toBeNull();
        Queue::assertPushed(PreviewMedia::class, 1);
        Queue::assertPushed(PreviewMedia::class, fn ($job) => $job->mediaId === $photo->id && $job->queue === null);
    });

    it('comes to every page open on the files once made, the sharer\'s too', function () {
        Queue::fake();
        upload($this, $this->member, UploadedFile::fake()->image('site.jpg', 800, 600));
        $photo = $this->project->media()->sole();
        Event::fake([ProjectChanged::class]);

        app()->call([new PreviewMedia($photo->id), 'handle']);

        expect($photo->fresh())->thumbnail->not->toBeNull()->width->toBe(800)->height->toBe(600)
            ->and(Storage::disk(Media::DISK)->exists($photo->fresh()->thumbnail))->toBeTrue();
        Event::assertDispatched(ProjectChanged::class, fn ($change) => $change->resource === 'media'
            && $change->id === $photo->id && $change->action === 'updated' && $change->by === null);
    });

    it('is not kept for a file removed for good before it was made', function () {
        Queue::fake();
        upload($this, $this->member, UploadedFile::fake()->image('site.jpg', 800, 600));
        $photo = $this->project->media()->sole();
        $this->as($this->member, $this->project)->delete(route('media.destroy', $photo));

        app()->call([new PreviewMedia($photo->id), 'handle']);

        expect(Media::withTrashed()->find($photo->id))->toBeNull()
            ->and(Storage::disk(Media::DISK)->allFiles())->toBe([]);
    });

    it('is made as the share goes up where the queue runs at once, as in development', function () {
        upload($this, $this->member, UploadedFile::fake()->image('site.jpg', 800, 600))->assertSessionHasNoErrors();

        expect($this->project->media()->sole()->thumbnail)->not->toBeNull();
    });
});

it('takes a description of its longest, in characters of four bytes, and refuses one more', function () {
    $share = fn (int $characters) => $this->as($this->member, $this->project)->post(route('media.store'), [
        'description' => str_repeat('😀', $characters),
        'files'       => [UploadedFile::fake()->create('minutes.pdf', 1, 'application/pdf')],
    ]);

    $share(256)->assertSessionHasErrors('description');
    $share(255)->assertSessionHasNoErrors();

    expect($this->project->media()->sole()->description)->toBe(str_repeat('😀', 255));
});
