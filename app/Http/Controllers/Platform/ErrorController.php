<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\ErrorEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Inertia\Response;

/** What went wrong in the app, latest first, for superadmins; marked solved, it goes */
class ErrorController extends Controller
{
    /** Each error without its trace (the longest part, rarely opened): whether it has one */
    public function index(): Response
    {
        $errors = ErrorEntry::query()
            ->select(['id', 'class', 'message', 'file', 'line', 'url', 'count', 'first_seen_at', 'last_seen_at'])
            ->selectRaw('trace IS NOT NULL AS has_trace')
            ->latest('last_seen_at')
            ->paginate(config('lists.per_page.errors'));

        return inertia('Platform/Errors', [
            'errors' => JsonResource::collection($errors->through(fn (ErrorEntry $error) => [...$error->toArray(), 'has_trace' => (bool) $error->has_trace])),
        ]);
    }

    /** An error's trace, asked for as it is opened */
    public function trace(ErrorEntry $error): JsonResponse
    {
        return response()->json(['trace' => $error->trace]);
    }

    public function destroy(ErrorEntry $error): RedirectResponse
    {
        $error->delete();

        return back()->with('success', __('flash.error_solved'));
    }
}
