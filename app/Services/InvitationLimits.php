<?php

namespace App\Services;

use App\Models\Project;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * How many people a project may invite: room for one more person (a Limited project's), and
 * mail within bounds, a day for the project and an hour for each address. Invitations count as
 * sent, so that resending or revoking never lets more mail go out.
 */
class InvitationLimits
{
    /**
     * Someone already in the project, or on their way (asked again, or to more), adds nobody:
     * only the others count against room.
     *
     * @throws ValidationException when a limit is reached
     */
    public function ensureWithin(Project $project, string $email): void
    {
        $maxMembers = $project->limit('members');
        $perDay = $project->limit('invitations_per_day');
        $perAddress = config('limits.invitations_per_address_per_hour');

        if ($maxMembers !== null) {
            $people = $project->memberships()->whereDoesntHaveRelation('user', 'email', $email)->count()
                + $project->invitations()->pending()->where('email', '!=', $email)->count();
            $alreadyCounted = $project->memberships()->whereRelation('user', 'email', $email)->exists()
                || $project->invitations()->pending()->where('email', $email)->exists();

            if (! $alreadyCounted && $people >= $maxMembers) {
                throw ValidationException::withMessages(['email' => __('validation.limit_members', ['max' => $maxMembers])]);
            }
        }

        if ($perDay !== null && RateLimiter::attempts(self::sentToday($project)) >= $perDay) {
            throw ValidationException::withMessages(['email' => __('validation.limit_invitations', ['max' => $perDay])]);
        }

        if ($perAddress !== null && RateLimiter::attempts(self::sentToAddress($project, $email)) >= $perAddress) {
            throw ValidationException::withMessages(['email' => __('validation.limit_invitations_address')]);
        }
    }

    /** One more sent, whatever becomes of it: replaced or revoked, it was mailed all the same */
    public function count(Project $project, string $email): void
    {
        RateLimiter::hit(self::sentToday($project), 24 * 3600);
        RateLimiter::hit(self::sentToAddress($project, $email), 3600);
    }

    private static function sentToday(Project $project): string
    {
        return "invitations-sent:{$project->id}";
    }

    private static function sentToAddress(Project $project, string $email): string
    {
        return "invitations-sent:{$project->id}:" . sha1($email);
    }
}
