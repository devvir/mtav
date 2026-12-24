<?php

namespace App\Http\Controllers;

use App\Http\Requests\PushSubscriptionRequest;
use App\Services\Push\PushService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * A browser or device someone allows to receive notifications, or no longer: each is the
 * person's own (one taken over by someone else signing in there becomes theirs).
 */
class PushSubscriptionController extends Controller
{
    public function store(PushSubscriptionRequest $request, PushService $push): RedirectResponse
    {
        $data = $request->validated();

        $push->subscribe($request->user(), $data['endpoint'], $data['keys']['p256dh'], $data['keys']['auth']);

        return back();
    }

    public function destroy(Request $request): RedirectResponse
    {
        $request->user()->pushSubscriptions()->where('endpoint', $request->string('endpoint'))->delete();

        return back();
    }
}
