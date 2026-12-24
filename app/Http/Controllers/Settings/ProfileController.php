<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProfileRequest;
use App\Services\AccountService;
use App\Services\Push\PushService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Response;

class ProfileController extends Controller
{
    public function edit(Request $request): Response
    {
        $user = $request->user();

        return inertia('Settings/Profile', [
            'profile' => $user->only('firstname', 'lastname', 'email', 'new_email', 'phone', 'email_public', 'phone_public', 'legal_id', 'about'),
            // The languages to pick from, each named in itself; theirs (null: the platform's)
            'languages' => config('app.locales'),
            'language'  => $user->locale,
            // What a browser needs to receive notifications (null: not set up here)
            'pushKey' => PushService::enabled() ? config('services.push.public_key') : null,
            // Which browsers send them to this person: a browser alone does not know
            'pushDevices' => $user->pushSubscriptions()->pluck('endpoint'),
        ]);
    }

    /**
     * A new email address takes the password, and waits for its confirmation. Whether another
     * account has it shows only then: this form tells nobody who has an account.
     */
    public function update(ProfileRequest $request, AccountService $accounts): RedirectResponse
    {
        $newEmail = $request->newEmail();

        if ($accounts->updateProfile($request->user(), $request->profile(), $newEmail, $request->changesEmail())) {
            return back()->with('info', __('flash.email_verification_sent', ['email' => $newEmail]));
        }

        return back()->with('success', __('flash.profile_updated'));
    }

    /**
     * Someone deletes their own account, giving their password: their memberships, devices and answers go with
     * it; what they gave their projects (files, events, lottery records) stays there,
     * without their name.
     */
    public function destroy(Request $request, AccountService $accounts): RedirectResponse
    {
        $request->validate(['password' => ['required', 'current_password']]);

        $accounts->deleteOwn($request->user(), first: fn () => Auth::logout());
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return to_route('home')->with('success', __('flash.own_account_deleted'));
    }
}
