<?php

namespace App\Http\Controllers;

use App\Http\Props\ChatPageProps;
use App\Http\Requests\Chat\PanelRequest;
use App\Models\Conversation;
use App\Services\ConversationService;
use App\Services\MessageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Response;

/**
 * The chat outside any project (on someone's own pages, in none yet or none chosen): their
 * conversation with the Assistant, the same chat a project has, with nobody else in it, open
 * from the start. What it does as a project's chat does, Chat\ChatActionsController.
 */
class AccountChatController extends Controller
{
    public function __construct(private ConversationService $conversations, private MessageService $messages, private ChatPageProps $page)
    {
    }

    public function index(Request $request): Response
    {
        $this->authorize('startChat', [Conversation::class, null]);

        return inertia('Chat/Index', $this->page->of($request, null, $this->conversations->assistantFor($request->user())));
    }

    /** The chat's window, which never leaves the page it opens over: all it shows, in JSON */
    public function panel(PanelRequest $request): JsonResponse
    {
        $this->authorize('startChat', [Conversation::class, null]);
        $open = $this->conversations->assistantFor($request->user());
        $this->messages->read($open, $request->user());
        if ($asked = $request->asked()) {
            $this->messages->read($open = $asked, $request->user());
        }

        return response()->json($this->page->of($request, null, $open));
    }
}
