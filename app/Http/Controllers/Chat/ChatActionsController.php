<?php

namespace App\Http\Controllers\Chat;

use App\Http\Controllers\Controller;
use App\Http\Requests\Chat\MessageRequest;
use App\Http\Requests\Chat\PinRequest;
use App\Http\Requests\Chat\ReportRequest;
use App\Http\Requests\Chat\UnsendRequest;
use App\Services\ConversationService;
use App\Services\MessageService;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * What the chat does the same in a project and outside any (registered in both route groups):
 * the conversation or message a request names knows which chat it is in, and each request
 * checks it is this one's.
 */
class ChatActionsController extends Controller
{
    public function __construct(private ConversationService $conversations, private MessageService $messages)
    {
    }

    /** The Assistant greeted them: once, wherever they go next */
    public function welcomed(Request $request): JsonResponse
    {
        $request->user()->forceFill(['welcomed_at' => now()])->save();

        return response()->json(['welcomed' => true]);
    }

    public function pin(PinRequest $request): RedirectResponse|JsonResponse
    {
        $this->conversations->pin($request->conversation(), $request->user(), $request->pinned());

        return $request->wantsJson() ? response()->json([]) : back();
    }

    public function send(MessageRequest $request): RedirectResponse|JsonResponse
    {
        $conversation = $request->conversation();
        $this->messages->post($conversation, $request->user(), $request->body());

        if ($request->wantsJson()) {
            return response()->json([]);
        }

        return $conversation->project_id
            ? to_route('chat.show', [$conversation->project_id, $conversation])
            : to_route('account.chat.index');
    }

    /** Their own message, reworded within the hour; never in the Assistant's conversation */
    public function updateMessage(MessageRequest $request): RedirectResponse|JsonResponse
    {
        $this->messages->edit($request->edited(), $request->body());

        return $request->wantsJson() ? response()->json([]) : back();
    }

    /** Their own message, deleted within the hour (with the Assistant, its answer too) */
    public function destroyMessage(UnsendRequest $request): RedirectResponse|JsonResponse
    {
        $this->messages->remove($request->message());

        return $request->wantsJson() ? response()->json([]) : back();
    }

    /** A report the Assistant drafted, sent to the platform's team (ReportService) */
    public function report(ReportRequest $request, ReportService $reports): JsonResponse
    {
        return $reports->send($request->message(), $request->action(), $request->user())
            ? response()->json(['sent' => true])
            : response()->json(['message' => __('chat.report_limit')], 429);
    }
}
