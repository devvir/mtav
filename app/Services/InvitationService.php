<?php

namespace App\Services;

use App\Enums\NotificationTarget;
use App\Enums\NotificationType;
use App\Jobs\DiscardFamilyIfEmpty;
use App\Models\Family;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\Project;
use App\Models\User;
use App\Notifications\InvitationNotification;
use App\Notifications\JoinedNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * People join a project by invitation: an emailed link, valid for a few days, that
 * creates their account (or adds the project to an existing one). Someone who already has
 * an account also finds it in the app, under its bell, leading to where they join.
 * Someone already taking part who has not joined their family, other than an admin, needs no
 * invitation to enter it: they are added at once, and told.
 */
class InvitationService
{
    public function __construct(private NotificationService $notifications, private InvitationLimits $limits)
    {
    }

    /**
     * @param array{email: string, firstname?: ?string, lastname?: ?string} $person
     *
     * @return Invitation|Membership  The invitation sent, or the place of someone added at once
     *
     * @throws ValidationException when the person is already in, or a limit is reached
     */
    public function invite(Project $project, User $inviter, array $person, ?Family $family, bool $asAdmin): Invitation|Membership
    {
        $email = strtolower(trim($person['email']));

        if (User::where('email', $email)->whereNotNull('blocked_at')->exists()) {
            throw ValidationException::withMessages(['email' => __('validation.account_blocked')]);
        }

        $this->ensureNotAlreadyIn($project, $email, $family, $asAdmin);

        // Someone in the project who has not joined their family: they join it at once
        $joinsAtOnce = $family && ! $asAdmin
            ? $project->memberships()->whereNull('family_id')->whereRelation('user', 'email', $email)
                // An admin who has not joined a family chose so: they are asked, unless they do it themselves
                ->where(fn ($query) => $query->where('is_admin', false)->orWhere('user_id', $inviter->id))
                ->first()
            : null;

        // Limits first: a refused invitation brings no archived family back, empty
        $joinsAtOnce || $this->limits->ensureWithin($project, $email);
        $family && $this->ensureFamilyTakes($family, $email, $inviter);

        if ($joinsAtOnce) {
            return $this->addToFamily($joinsAtOnce, $family, $inviter);
        }

        $token = Str::random(48);

        $invitation = DB::transaction(function () use ($project, $inviter, $person, $email, $family, $asAdmin, $token) {
            $invitation = $project->invitations()->create([
                'family_id'  => $family?->id,
                'is_admin'   => $asAdmin,
                'email'      => $email,
                'firstname'  => $person['firstname'] ?? null,
                'lastname'   => $person['lastname'] ?? null,
                'token_hash' => Invitation::hashToken($token),
                'invited_by' => $inviter->id,
                'expires_at' => now()->addDays(config('limits.invitation_days')),
            ]);

            /**
             * A newer invitation replaces any pending one for the same person: one by one, once
             * the new one stands, so that a family waiting only for the old one goes at once, and
             * one waiting for both stays
             */
            $project->invitations()->pending()->where('email', $email)->whereKeyNot($invitation->id)->get()->each->delete();

            return $invitation;
        });

        $this->limits->count($project, $email);

        // Nothing else happens the moment it expires
        $family && DiscardFamilyIfEmpty::dispatch($family->id)->delay(now()->addDays(config('limits.invitation_days'))->addMinute());

        $this->tellInvited($invitation->setRelation('project', $project), $token, $inviter);

        return $invitation;
    }

    /** What the person inviting is told happened */
    public function outcome(Invitation|Membership $result): string
    {
        return $result instanceof Membership
            ? __('flash.added_to_family', ['name' => $result->user->name, 'family' => $result->family->name])
            : __('flash.invitation_sent', ['email' => $result->email]);
    }

    /**
     * Accept an invitation on behalf of a (new or existing) user. Accepted twice at the same
     * moment (a double tap), the second finds it done.
     */
    public function accept(Invitation $invitation, User $user): Membership
    {
        abort_if($user->isSuperadmin(), 404);

        $alreadyAccepted = false;

        $membership = DB::transaction(function () use ($invitation, $user, &$alreadyAccepted) {
            $alreadyAccepted = (bool) Invitation::whereKey($invitation->id)->lockForUpdate()->value('accepted_at');

            $membership = Membership::firstOrNew([
                'user_id'    => $user->id,
                'project_id' => $invitation->project_id,
            ]);

            if ($alreadyAccepted) {
                return $membership;
            }

            // An invitation brings someone into a family, never out of the one they are in
            // (admins move people, on purpose, from the people page)
            $membership->family_id = $membership->family_id ?? $invitation->family_id;
            $membership->is_admin = $invitation->is_admin || $membership->is_admin;
            $membership->save();
            $user->unsetRelation('memberships');

            $invitation->update(['accepted_at' => now()]);

            /** Whoever accepts an emailed link proves they own the address */
            $user->email === $invitation->email && ! $user->hasVerifiedEmail() && $user->markEmailAsVerified();

            return $membership;
        });

        if ($alreadyAccepted) {
            return $membership;
        }

        $this->notifications->send(
            NotificationTarget::PROJECT,
            NotificationType::MEMBER_JOINED,
            title: 'notifications.member_joined_title',
            message: $invitation->family ? 'notifications.member_joined_family_message' : 'notifications.member_joined_message',
            params: ['name' => $user->name, 'family' => $invitation->family?->name],
            url: route('people.show', ['project' => $invitation->project_id, 'member' => $user->id]),
            trigger: $user,
            targetId: $invitation->project_id,
        );

        return $membership;
    }

    /** Whoever someone else put in a family hears of it, in the app and by email */
    public function tellAddedToFamily(Membership $membership, User $by): void
    {
        $user = $membership->user;
        $family = $membership->family;

        if (! $user->is($by)) {
            $this->notifications->send(
                NotificationTarget::PRIVATE,
                NotificationType::ADDED_TO_FAMILY,
                title: 'notifications.added_to_family_title',
                message: 'notifications.added_to_family_message',
                params: ['name' => $by->name, 'family' => $family->name, 'project' => $membership->project->name],
                url: route('projects.show', $membership->project_id),
                trigger: $by,
                targetId: $user->id,
            );
            $user->notify(new JoinedNotification($membership, $by));
        }
    }

    /**
     * The invitation by email, and in the app for an account whose address was confirmed (one
     * never confirmed may not be the address's owner: the email reaches them alone). A support
     * account's address is nobody's business: its invitation looks sent, and stays unanswered
     * (no email, no notice; it can never be accepted).
     */
    private function tellInvited(Invitation $invitation, string $token, User $inviter): void
    {
        $invitee = User::firstWhere('email', $invitation->email);
        if ($invitee?->isSuperadmin()) {
            return;
        }

        Notification::route('mail', $invitation->email)->notify(new InvitationNotification($invitation, $token));

        if ($invitee?->hasVerifiedEmail()) {
            $this->notifications->send(
                NotificationTarget::PRIVATE,
                NotificationType::INVITATION_RECEIVED,
                title: 'notifications.invitation_received_title',
                message: 'notifications.invitation_received_message',
                params: ['name' => $inviter->name, 'project' => $invitation->project->name],
                url: route('projects.index'),
                trigger: $inviter,
                targetId: $invitee->id,
            );
        }
    }

    /**
     * A family's decline stands against admins too, and only its own members can lift it: one
     * inviting the person does. An archived family comes back with someone on the way.
     */
    private function ensureFamilyTakes(Family $family, string $email, User $inviter): void
    {
        $declined = $family->joinRequests()->declined()->whereRelation('user', 'email', $email);

        if ($family->memberships()->where('user_id', $inviter->id)->exists()) {
            $declined->delete();
        } elseif ($declined->exists()) {
            throw ValidationException::withMessages(['email' => __('validation.family_declined_them')]);
        }

        if ($family->trashed()) {
            // With the project held still: a run starting meanwhile has this family, or it is refused
            $family->project->holdingLottery(function () use ($family) {
                $family->project->ensureLotteryNotRunning();
                $family->project->ensureRoomForFamily('email');
                $family->restore();
            });
        }
    }

    private function addToFamily(Membership $membership, Family $family, User $by): Membership
    {
        $user = $membership->user;

        DB::transaction(function () use ($membership, $family, $user) {
            $membership->update(['family_id' => $family->id]);
            // One by one: a family waiting only for one of them may have nobody left
            $membership->project->invitations()->pending()->where('email', $user->email)->get()->each->delete();
            $user->unsetRelation('memberships');
        });

        $this->tellAddedToFamily($membership, $by);

        return $membership;
    }

    private function ensureNotAlreadyIn(Project $project, string $email, ?Family $family, bool $asAdmin): void
    {
        $membership = $project->memberships()->whereRelation('user', 'email', $email)->first();

        $alreadyIn = $membership
            && (! $family || $membership->family_id)
            && (! $asAdmin || $membership->is_admin);

        if ($alreadyIn) {
            throw ValidationException::withMessages(['email' => __('validation.already_in_project')]);
        }
    }
}
