<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An invitation to a support account: a superadmin, on an address not in the app yet */
class SupportInvitation extends Model
{
    protected $fillable = ['email', 'token_hash', 'invited_by', 'expires_at', 'accepted_at'];

    protected $casts = [
        'expires_at'  => 'datetime',
        'accepted_at' => 'datetime',
    ];

    public static function findByToken(string $token): ?self
    {
        return static::firstWhere('token_hash', Invitation::hashToken($token));
    }

    public function inviter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by');
    }

    /** Unanswered and in time, from someone who still runs the platform */
    public function isPending(): bool
    {
        return ! $this->accepted_at && $this->expires_at->isFuture()
            && $this->inviter?->isSuperadmin() && ! $this->inviter->isBlocked();
    }

    public function scopePending(Builder $query): void
    {
        $query->whereNull('accepted_at')->where('expires_at', '>', now());
    }
}
