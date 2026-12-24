<?php

namespace App\Services;

use App\Models\Family;
use App\Models\FamilyJoinRequest;
use App\Models\Project;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Admins placing someone in the project: moving them between families (or out of one, where
 * guests are welcome), granting the admin role, or removing them. Admins are peers: none takes
 * the role from another, nor removes one; only a superadmin does, as a last resort (an admin's
 * account taken over, say), even to the project's last admin: an emergency is an emergency, and
 * the superadmin then names another. An admin gives the role up themselves, unless they are the
 * last. A move or a removal holds the lottery still: a run starting at the same moment has it,
 * or it is refused.
 */
class MembershipService
{
    public function __construct(private InvitationService $invitations)
    {
    }

    /**
     * @throws ValidationException when they would be left with neither a family nor a role
     *                             without guests, the family declined them, a run is being
     *                             solved, or an admin would take the role from another
     */
    public function place(Project $project, User $person, ?int $familyId, bool $asAdmin, User $by): void
    {
        $membership = $person->membershipIn($project);
        $moved = $familyId !== ($membership->family_id ? (int) $membership->family_id : null);
        $demoted = $membership->is_admin && ! $asAdmin;

        if ($demoted && ! $by->isSuperadmin()) {
            throw ValidationException::withMessages(['member' => __('validation.admins_are_peers')]);
        }

        if (! $asAdmin && ! $familyId && ! $project->allows_guests) {
            throw ValidationException::withMessages(['family_id' => __('validation.member_needs_family')]);
        }

        $project->holdingLottery(function () use ($project, $person, $membership, $familyId, $asAdmin, $moved, $demoted) {
            $moved && $this->ensureCanMove($project, $person, $familyId);

            $membership->update(['family_id' => $familyId, 'is_admin' => $asAdmin]);
            $this->dropInvitationsUndoing($project, $person, $moved, $demoted);
        });

        if ($moved && $familyId) {
            $this->invitations->tellAddedToFamily($membership->fresh(), $by);
        }
    }

    /**
     * Out of the project, and out of what they were invited to: an old invitation would bring
     * them back, role and all.
     *
     * @throws ValidationException when a run is being solved, or an admin would remove another
     */
    public function remove(Project $project, User $person, User $by): void
    {
        if ($person->membershipIn($project)?->is_admin && ! $by->isSuperadmin()) {
            throw ValidationException::withMessages(['member' => __('validation.admins_are_peers')]);
        }

        $project->holdingLottery(function () use ($project, $person) {
            $project->ensureLotteryNotRunning();

            $this->takeOut($project, $person);
        });
    }

    /**
     * Someone leaving the project themselves.
     *
     * @throws ValidationException when a run is being solved, or they are its only admin
     */
    public function leave(Project $project, User $person): void
    {
        $membership = $person->membershipIn($project);

        $project->holdingLottery(function () use ($project, $person, $membership) {
            $project->ensureLotteryNotRunning();
            $project->keepingAnAdmin($person, 'membership', fn () => $membership->delete());
        });
    }

    /**
     * An admin giving the role up. They stay as they were otherwise: in their family, or as a
     * guest where the project has them; with neither, giving the role up is leaving the
     * project, which they say they mean (`$leaving`).
     *
     * @return bool whether they left the project
     *
     * @throws ValidationException when they are its only admin, or would leave without saying so
     */
    public function renounce(Project $project, User $person, bool $leaving): bool
    {
        $membership = $person->membershipIn($project);
        $leaves = ! $membership->family_id && ! $project->allows_guests;

        if ($leaves && ! $leaving) {
            throw ValidationException::withMessages(['role' => __('validation.role_means_leaving')]);
        }

        $project->holdingLottery(function () use ($project, $person, $membership, $leaves) {
            $leaves && $project->ensureLotteryNotRunning();

            $project->keepingAnAdmin($person, 'role', function () use ($project, $person, $membership, $leaves) {
                if ($leaves) {
                    $this->takeOut($project, $person);
                } else {
                    $membership->update(['is_admin' => false]);
                    $this->dropInvitationsUndoing($project, $person, moved: false, demoted: true);
                }
            });
        });

        return $leaves;
    }

    private function takeOut(Project $project, User $person): void
    {
        $person->membershipIn($project)->delete();
        // One by one: a family waiting only for one of them may have nobody left
        $project->invitations()->pending()->where('email', $person->email)->get()->each->delete();
    }

    /** @throws ValidationException */
    private function ensureCanMove(Project $project, User $person, ?int $familyId): void
    {
        $project->ensureLotteryNotRunning();

        if (! $familyId) {
            return;
        }

        // A family's decline stands against admins too: only someone in it lifts it
        if (FamilyJoinRequest::declined()->where('family_id', $familyId)->where('user_id', $person->id)->exists()) {
            throw ValidationException::withMessages(['family_id' => __('validation.family_declined_them')]);
        }

        // Moving someone into an archived family brings it back: it takes room again
        if (Family::onlyTrashed()->whereKey($familyId)->exists()) {
            $project->ensureRoomForFamily('family_id');
        }
    }

    /** What they were invited to no longer stands: it would undo this, on accepting */
    private function dropInvitationsUndoing(Project $project, User $person, bool $moved, bool $demoted): void
    {
        $project->invitations()->pending()->where('email', $person->email)
            ->where(fn ($invitation) => $invitation
                ->when($demoted, fn ($query) => $query->orWhere('is_admin', true))
                ->when($moved, fn ($query) => $query->orWhereNotNull('family_id'))
                ->orWhereRaw('1 = 0'))
            // One by one: a family waiting only for one of them may have nobody left
            ->get()->each->delete();
    }
}
