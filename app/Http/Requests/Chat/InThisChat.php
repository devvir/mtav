<?php

namespace App\Http\Requests\Chat;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\Project;

/**
 * For requests to what the chat does alike in a project and outside any
 * (Chat\ChatActionsController): the conversation or message the route names, found only among
 * this chat's (a project's, or with none, the one outside any); any other is a 404.
 */
trait InThisChat
{
    private ?Conversation $namedConversation = null;

    private ?Message $namedMessage = null;

    /** The project whose chat this is (null: the one outside any) */
    protected function chatProject(): ?Project
    {
        return $this->route('project');
    }

    protected function namedConversation(): Conversation
    {
        $named = $this->route('conversation');

        return $this->namedConversation ??= $named instanceof Conversation
            ? $this->ofThisChat($named)
            : Conversation::where('project_id', $this->chatProject()?->id)->findOrFail($named);
    }

    protected function namedMessage(): ?Message
    {
        $named = $this->route('message');

        if ($named === null) {
            return null;
        }

        return $this->namedMessage ??= $named instanceof Message
            ? $this->ofThisChat($named)
            : Message::whereRelation('conversation', 'project_id', $this->chatProject()?->id)->findOrFail($named);
    }

    private function ofThisChat(Conversation|Message $model): Conversation|Message
    {
        $conversation = $model instanceof Message ? $model->conversation : $model;
        abort_unless($conversation->project_id === $this->chatProject()?->id, 404);

        return $model;
    }
}
