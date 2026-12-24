<?php

namespace App\Models;

use App\Enums\NotificationTarget;
use App\Enums\NotificationType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/**
 * An in-app notification, addressed to one user (private), to everyone in a project,
 * or to the platform's superadmins (global).
 */
class Notification extends Model
{
    protected $fillable = [
        'type',
        'target',
        'target_id',
        'data',
        'triggered_by',
    ];

    protected $casts = [
        'data'      => 'array',
        'type'      => NotificationType::class,
        'target'    => NotificationTarget::class,
        'target_id' => 'integer',
    ];

    public function readers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'notification_reads')->withPivot('read_at');
    }

    /** Whether it is among those this person receives (scopeFor, the one rule of who gets what) */
    public function isFor(User $user): bool
    {
        return static::for($user)->whereKey($this->id)->exists();
    }

    public function markAsReadBy(User $user): void
    {
        $this->readers()->syncWithoutDetaching([$user->id => ['read_at' => now()]]);
    }

    public function markAsUnreadBy(User $user): void
    {
        $this->readers()->detach($user->id);
    }

    /**
     * Notifications a user receives, newest first, from their registration on (a project's,
     * from when they joined it), each with a `read` flag for that user. An archived
     * project's are no longer among them, nor what they themselves did (joining, posting: it
     * tells the others).
     */
    public function scopeFor(Builder $query, User $user): void
    {
        $query
            ->joinSub(self::addressedTo($user), 'addressed', 'addressed.notification_id', '=', 'notifications.id')
            ->where(fn (Builder $q) => $q
                ->where('notifications.target', NotificationTarget::PRIVATE)
                ->orWhereNull('notifications.triggered_by')
                ->orWhere('notifications.triggered_by', '!=', $user->id))
            ->where('notifications.created_at', '>=', $user->created_at)
            ->withExists(['readers as read' => fn (Builder $q) => $q->whereKey($user->id)])
            ->orderByDesc('notifications.id');
    }

    /**
     * The ids of those addressed to them: to them alone, to a project they joined (from when they
     * joined it), to every superadmin when they are one. One lookup on (target, target_id, id) for
     * each way, so finding theirs reads theirs, never the whole table.
     */
    private static function addressedTo(User $user): QueryBuilder
    {
        $addressed = fn (NotificationTarget $target) => DB::table('notifications')
            ->select('notifications.id as notification_id')
            ->where('notifications.target', $target);

        return $addressed(NotificationTarget::PRIVATE)->where('notifications.target_id', $user->id)
            ->unionAll($addressed(NotificationTarget::PROJECT)
                ->whereIn('notifications.target_id', Project::select('id')->whereIn('id', $user->memberships->pluck('project_id')))
                ->whereExists(fn ($joined) => $joined->from('memberships')
                    ->where('memberships.user_id', $user->id)
                    ->whereColumn('memberships.project_id', 'notifications.target_id')
                    ->whereColumn('memberships.created_at', '<=', 'notifications.created_at')))
            ->when($user->isSuperadmin(), fn (QueryBuilder $union) => $union->unionAll($addressed(NotificationTarget::GLOBAL)));
    }

    public function scopeUnreadBy(Builder $query, User $user): void
    {
        $query->whereDoesntHave('readers', fn (Builder $q) => $q->whereKey($user->id));
    }

    /**
     * Its title and message, in a language (the current one by default)
     *
     * @return array{title: string, message: string}
     */
    public function text(?string $locale = null): array
    {
        $params = $this->data['params'] ?? [];

        return [
            'title'   => __($this->data['title'] ?? '', $params, $locale),
            'message' => __($this->data['message'] ?? '', $params, $locale),
        ];
    }
}
