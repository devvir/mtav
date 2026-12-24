<?php

namespace App\Events;

use App\Enums\NotificationTarget;
use App\Models\Notification;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Pushes a new notification to the people it is addressed to, while they are online.
 *
 * @see routes/channels.php
 */
class NotificationSent implements ShouldBroadcast
{
    use Dispatchable;
    use InteractsWithSockets;

    /** Sent before and marked unread again (several of a kind told in one), rather than new */
    public bool $again;

    public function __construct(public Notification $notification)
    {
        $this->again = ! $notification->wasRecentlyCreated;
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [match ($this->notification->target) {
            NotificationTarget::PRIVATE => new PrivateChannel("users.{$this->notification->target_id}"),
            NotificationTarget::PROJECT => new PrivateChannel("projects.{$this->notification->target_id}"),
            NotificationTarget::GLOBAL  => new PrivateChannel('superadmins'),
        },
        ];
    }

    /** Apart from what takes long: it reaches people at once */
    public function broadcastQueue(): string
    {
        return 'realtime';
    }

    public function broadcastAs(): string
    {
        return 'notification';
    }

    /**
     * What each open page needs to show it and count it, without asking the server: its words
     * in every language (each reader shows their own) and who caused it (not shown to them,
     * unless it was addressed to them alone).
     *
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        $notification = $this->notification;

        return [
            'id'         => $notification->id,
            'type'       => $notification->type->value,
            'target'     => $notification->target->value,
            'by'         => $notification->triggered_by,
            'again'      => $this->again,
            'url'        => $notification->data['url'] ?? null,
            'created_at' => $notification->created_at?->toJSON(),
            'text'       => collect(array_keys(config('app.locales')))
                ->mapWithKeys(fn (string $locale) => [$locale => $notification->text($locale)])
                ->all(),
        ];
    }
}
