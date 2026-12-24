<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Invitation;
use App\Models\JoinRequest;
use App\Models\SupportInvitation;
use App\Models\User;
use App\Notifications\EmailChangeNotice;
use App\Notifications\SupportInvitationNotification;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * An account's beginning from a link, and its end. Deleting is bookkeeping: the account goes,
 * and its email may sign up again. Blocking keeps it, closed, its email taken, so that it never
 * joins again. Support accounts (superadmins) come only from an invitation of their own.
 */
class AccountService
{
    /** Each email change mails an address they typed: a few an hour, never a way to send mail */
    private const EMAIL_CHANGES_PER_HOUR = 5;

    /**
     * An account opened from a link mailed to its address (an invitation), signed in at once:
     * following the link proved the address. What the link grants (a role, the address
     * confirmed) is set with it, and what must happen with it ($with) in the same transaction.
     *
     * @param  array{firstname: string, lastname?: ?string, password: string}  $person  What they chose
     * @param  array<string, mixed>  $granted  Attributes nobody fills in from a form
     * @param  ?callable(User): void  $with
     *
     * @throws UniqueConstraintViolationException when another account took the address meanwhile
     */
    public function open(array $person, string $email, array $granted = [], ?callable $with = null): User
    {
        $open = function () use ($person, $email, $granted, $with) {
            $user = (new User())->forceFill([
                'firstname' => $person['firstname'],
                'lastname'  => $person['lastname'] ?? null,
                'password'  => $person['password'],
                'email'     => $email,
                ...$granted,
            ]);
            $user->save();
            $with && $with($user);

            return $user;
        };
        $user = $with ? DB::transaction($open) : $open();

        Auth::login($user);
        session()->regenerate();

        return $user;
    }

    /**
     * @throws ValidationException when it is the only admin of a project
     */
    public function ensureCanGo(User $user, string $errorKey = 'confirmation'): void
    {
        $alone = $user->projects()->wherePivot('is_admin', true)->orderBy('projects.id')->lockForUpdate()->get()
            ->filter(fn ($project) => $project->admins()->count() === 1);

        if ($alone->isNotEmpty()) {
            throw ValidationException::withMessages([$errorKey => __('validation.only_admin_of', [
                'projects' => $alone->pluck('name')->join(', '),
            ]),
            ]);
        }
    }

    /**
     * Deleting, with the account's projects held still: two admins of one project leaving at
     * the same moment cannot both pass.
     *
     * @param  ?callable  $first  What must happen once it may go, before the account is gone
     *
     * @throws ValidationException when it is the only admin of a project
     */
    public function deleteIfItCanGo(User $user, string $errorKey = 'confirmation', ?callable $first = null): void
    {
        DB::transaction(function () use ($user, $errorKey, $first) {
            $this->ensureCanGo($user, $errorKey);
            $first && $first();
            $this->delete($user);
        });
    }

    /**
     * Someone deleting their own account. Never the deployment's owner, nor a project's only
     * admin (it would be left without anyone to run it).
     *
     * @param  ?callable  $first  What must happen once it may go, before the account is gone
     *
     * @throws ValidationException when they are the owner or the only admin of a project
     */
    public function deleteOwn(User $user, ?callable $first = null): void
    {
        if ($user->is_owner) {
            throw ValidationException::withMessages(['confirmation' => __('validation.owner_stays')]);
        }

        $this->deleteIfItCanGo($user, first: $first);
    }

    /**
     * A superadmin taking an account away, or closing it for good (or opening it again).
     *
     * @throws ValidationException when the account is theirs, or one that runs the platform
     */
    public function deleteBy(User $user, User $by): void
    {
        $this->ensureNotProtected($user, $by);
        $this->deleteIfItCanGo($user, 'account');
    }

    /** @throws ValidationException when the account is theirs, or one that runs the platform */
    public function blockBy(User $user, bool $block, User $by): void
    {
        $this->ensureNotProtected($user, $by);
        $block ? $this->block($user) : $this->unblock($user);
    }

    /**
     * Someone changing their profile. A new email address replaces the current one once
     * confirmed from the new inbox (owning it is what the link proves), and the old one hears
     * of it; going back to the current one drops what was pending.
     *
     * @param  bool  $changesEmail  Whether $email is neither theirs nor the one already waiting
     *
     * @return bool whether a new address waits for its confirmation
     *
     * @throws ValidationException when they asked for a new address too often lately
     */
    public function updateProfile(User $user, array $profile, ?string $email, bool $changesEmail): bool
    {
        $changesEmail && $this->ensureMayChangeEmail($user);

        $user->update($profile);

        if ($changesEmail) {
            $user->update(['new_email' => $email]);
            $user->notify(new VerifyEmailNotification($email));
            $user->notify(new EmailChangeNotice($email));

            return true;
        }

        $email === $user->email && $user->update(['new_email' => null]);

        return false;
    }

    /**
     * A support account (a superadmin) invited, on an address with no account: it is apart from
     * anyone's place in a project. Whoever already has an account uses another address. A newer
     * invitation replaces any pending one for the same address.
     *
     * @throws ValidationException when an account has that address
     */
    public function inviteSupport(string $email, User $by): SupportInvitation
    {
        // Emails are kept in lower case
        $email = strtolower($email);

        if (User::where('email', $email)->exists()) {
            throw ValidationException::withMessages(['email' => __('validation.support_email_taken')]);
        }

        $token = Str::random(48);
        $invitation = DB::transaction(function () use ($by, $email, $token) {
            SupportInvitation::where('email', $email)->whereNull('accepted_at')->delete();

            return SupportInvitation::create([
                'email'      => $email,
                'token_hash' => Invitation::hashToken($token),
                'invited_by' => $by->id,
                'expires_at' => now()->addDays(config('limits.invitation_days')),
            ]);
        });

        Notification::route('mail', $email)->notify(new SupportInvitationNotification($invitation, $token));

        return $invitation;
    }

    /**
     * The superadmin role taken away (it is only ever given by an invitation). Never one's own,
     * nor the deployment's first superadmin's: nobody could bring them back.
     *
     * @throws ValidationException when it is their own, or the owner's
     */
    public function revokeSuperadmin(User $user, User $by): void
    {
        if ($user->is($by)) {
            throw ValidationException::withMessages(['grant' => __('validation.cannot_revoke_self')]);
        }

        if ($user->is_owner) {
            throw ValidationException::withMessages(['grant' => __('validation.owner_keeps_role')]);
        }

        DB::transaction(function () use ($user) {
            $user->forceFill(['is_superadmin' => false])->save();
            $this->voidSupportInvitations($user);
        });
    }

    public function delete(User $user): void
    {
        $avatar = $user->avatar;
        // Their conversations with the Assistant were theirs alone
        Conversation::assistantOf($user)->delete();
        // One by one: a family left with nobody goes with them
        $user->memberships()->get()->each->delete();
        $user->delete();
        $avatar && Storage::disk('public')->delete($avatar);
    }

    /** Out of every project at once, every session ended; nothing waiting for them stays */
    public function block(User $user): void
    {
        DB::transaction(function () use ($user) {
            $user->forceFill(['blocked_at' => now(), 'remember_token' => Str::random(60)])->save();
            $user->memberships()->get()->each->delete();
            $user->unsetRelation('memberships');
            // One by one: a family waiting only for one of them may have nobody left
            Invitation::pending()->where('email', $user->email)->get()->each->delete();
            JoinRequest::where('user_id', $user->id)->delete();
            // Support accounts they invited are theirs no more to give
            $this->voidSupportInvitations($user);
            // Nothing reaches their devices any more: unblocked, a device is allowed again
            $user->pushSubscriptions()->delete();
            $this->endSessions($user);
        });
    }

    /** Signed out everywhere, but for the session named (the browser that just proved itself) */
    public function endSessions(User $user, ?string $except = null): void
    {
        DB::table(config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->when($except, fn ($sessions) => $sessions->where('id', '!=', $except))
            ->delete();
    }

    /** What someone who no longer runs the platform invited, unanswered yet, is never answered */
    public function voidSupportInvitations(User $inviter): void
    {
        SupportInvitation::where('invited_by', $inviter->id)->whereNull('accepted_at')->delete();
    }

    public function unblock(User $user): void
    {
        $user->forceFill(['blocked_at' => null])->save();
    }

    private function ensureMayChangeEmail(User $user): void
    {
        $key = "email-change:{$user->id}";

        if (RateLimiter::tooManyAttempts($key, self::EMAIL_CHANGES_PER_HOUR)) {
            throw ValidationException::withMessages(['email' => __('validation.email_changes_limit')]);
        }

        RateLimiter::hit($key, 3600);
    }

    /** Not oneself, nor anyone who runs the platform: their role goes first */
    private function ensureNotProtected(User $user, User $by): void
    {
        if ($user->is($by) || $user->isSuperadmin() || $user->is_owner) {
            throw ValidationException::withMessages(['account' => __('validation.account_protected')]);
        }
    }
}
