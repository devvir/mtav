<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Http\Props\ChatPageProps;
use App\Http\Requests\Chat\ConversationRequest;
use App\Http\Requests\Chat\PanelRequest;
use App\Models\Conversation;
use App\Models\Project;
use App\Services\Assistant\Places;
use App\Services\ConversationService;
use App\Services\MessageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Response;

/**
 * A project's chat: someone's conversations (the latest first), one of them open, and
 * starting new ones with anyone of the project. Outside any project, AccountChatController;
 * what both do alike, Chat\ChatActionsController.
 */
class ChatController extends Controller
{
    public function __construct(private ConversationService $conversations, private MessageService $messages, private ChatPageProps $page)
    {
    }

    public function index(Request $request, Project $project): Response
    {
        $this->authorize('startChat', [Conversation::class, $project]);
        $this->conversations->assistantWithoutMembership($request->user(), $project);

        return inertia('Member/Chat/Index', $this->page->of($request, $project, null));
    }

    public function show(Request $request, Project $project, Conversation $conversation): Response
    {
        $this->authorize('readChat', $conversation);
        $this->messages->read($conversation, $request->user());

        return inertia('Member/Chat/Index', $this->page->of($request, $project, $conversation));
    }

    /** The chat's window, which never leaves the page it opens over: all it shows, in JSON */
    public function panel(PanelRequest $request, Project $project): JsonResponse
    {
        $this->authorize('startChat', [Conversation::class, $project]);
        $this->conversations->assistantWithoutMembership($request->user(), $project);
        $open = $request->asked();
        $open && $this->messages->read($open, $request->user());

        return response()->json($this->page->of($request, $project, $open));
    }

    public function store(ConversationRequest $request, Project $project): RedirectResponse|JsonResponse
    {
        $conversation = $this->conversations->start($project, $request->user(), $request->validated('people'), $request->validated('title'));

        return $request->wantsJson()
            ? response()->json(['conversation' => $conversation->id])
            : to_route('chat.show', [$project, $conversation]);
    }

    /** A group's name, and people added to it */
    public function update(ConversationRequest $request, Project $project, Conversation $conversation): RedirectResponse|HttpResponse
    {
        $this->conversations->update($conversation, $request->validated());

        return $request->wantsJson() ? response()->noContent() : back();
    }

    public function leave(Request $request, Project $project, Conversation $conversation): RedirectResponse|HttpResponse
    {
        $this->authorize('leaveGroup', $conversation);
        $this->conversations->leave($conversation, $request->user());

        return $request->wantsJson() ? response()->noContent() : to_route('chat.index', $project)->with('success', __('flash.conversation_left'));
    }

    /**
     * A conversation with one of the project's admins, for whoever asks: the one they already
     * talk with, if any, or any of them. Who they are is the server's to know.
     */
    public function writeToAdmin(Request $request, Project $project, Places $places): JsonResponse
    {
        $this->authorize('startChat', [Conversation::class, $project]);
        $user = $request->user();
        $admins = $places->admins($user, $project)->pluck('users.id');
        abort_if($admins->isEmpty(), 404);

        $talked = Conversation::where('project_id', $project->id)
            ->whereIn('pair', $admins->map(fn (int $admin) => Conversation::pairOf($user->id, $admin)))
            ->latest('last_message_at')
            ->first();

        return response()->json(['conversation' => ($talked ?? $this->conversations->start($project, $user, [$admins->random()]))->id]);
    }
}
