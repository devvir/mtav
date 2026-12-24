<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\BlockAccountRequest;
use App\Http\Requests\Platform\SuperadminRequest;
use App\Http\Requests\Platform\SupportInvitationRequest;
use App\Models\SupportInvitation;
use App\Models\User;
use App\Services\AccountService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Inertia\Response;

/**
 * Every account on the platform.
 */
class UserController extends Controller
{
    public function index(Request $request): Response
    {
        $users = User::withCount('memberships')
            ->when($request->q, fn ($q, $search) => $q->search($search, byEmail: true))
            ->when($request->boolean('superadmins'), fn ($q) => $q->where('is_superadmin', true))
            ->alphabetically()
            ->paginate(config('lists.per_page.users'))
            ->withQueryString();

        return inertia('Platform/Users', [
            'users' => JsonResource::collection($users->through(fn (User $user) => [
                'id'             => $user->id,
                'name'           => $user->name,
                'email'          => $user->email,
                'is_superadmin'  => $user->isSuperadmin(),
                'is_owner'       => $user->is_owner,
                'blocked_at'     => $user->blocked_at,
                'verified'       => $user->hasVerifiedEmail(),
                'projects_count' => $user->memberships_count,
                'created_at'     => $user->created_at,
            ])),
            'filters' => ['q' => $request->q, 'superadmins' => $request->boolean('superadmins')],
        ]);
    }

    /** Closing an account for good, its email taken (or opening it again) */
    public function block(BlockAccountRequest $request, User $user, AccountService $accounts): RedirectResponse
    {
        $accounts->blockBy($user, $request->blocks(), $request->user());

        return back()->with('success', __($request->blocks() ? 'flash.account_blocked' : 'flash.account_unblocked', ['name' => $user->name]));
    }

    /** Taking an account away: bookkeeping, and they may sign up again */
    public function destroy(Request $request, User $user, AccountService $accounts): RedirectResponse
    {
        $name = $user->name;
        $accounts->deleteBy($user, $request->user());

        return back()->with('success', __('flash.account_deleted', ['name' => $name]));
    }

    /** Who manages the whole platform: a page of its own, for a rare decision */
    public function superadmins(): Response
    {
        return inertia('Platform/Superadmins', [
            'superadmins' => User::where('is_superadmin', true)->alphabetically()->get()
                ->map(fn (User $user) => $user->only('id', 'name', 'email', 'is_owner')),
            // Sent and not answered yet: taken back from here
            'invitations' => SupportInvitation::pending()->with('inviter')->latest()->get()
                ->map(fn (SupportInvitation $invitation) => [
                    'id'         => $invitation->id,
                    'email'      => $invitation->email,
                    'inviter'    => $invitation->inviter?->name,
                    'expires_at' => $invitation->expires_at,
                ]),
        ]);
    }

    /** A support account (a superadmin) is invited, on an address with no account */
    public function grant(SupportInvitationRequest $request, AccountService $accounts): RedirectResponse
    {
        $invitation = $accounts->inviteSupport($request->validated('email'), $request->user());

        return back()->with('success', __('flash.invitation_sent', ['email' => $invitation->email]));
    }

    /** The role is taken away here; it is only ever given by an invitation (grant) */
    public function superadmin(SuperadminRequest $request, User $user, AccountService $accounts): RedirectResponse
    {
        $accounts->revokeSuperadmin($user, $request->user());

        return back()->with('success', __('flash.superadmin_revoked', ['name' => $user->name]));
    }

    /** A support invitation taken back before anyone answered it: its link stops working */
    public function revokeInvitation(SupportInvitation $invitation): RedirectResponse
    {
        abort_if((bool) $invitation->accepted_at, 404);

        $invitation->delete();

        return back()->with('success', __('flash.invitation_revoked'));
    }
}
