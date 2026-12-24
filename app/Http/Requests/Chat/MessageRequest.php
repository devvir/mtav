<?php

namespace App\Http\Requests\Chat;

use App\Models\Conversation;
use App\Models\Message;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * What a message says, written or reworded by whoever may: some words, short with the
 * Assistant. Only in this chat's conversations (a project's, or with none, the one outside any).
 */
class MessageRequest extends FormRequest
{
    use InThisChat;

    public function authorize(): bool
    {
        $edited = $this->edited();

        $edited
            ? Gate::authorize('editMessage', [Conversation::class, $edited])
            : Gate::authorize('writeChat', $this->conversation());

        return true;
    }

    public function rules(): array
    {
        $max = $this->conversation()->is_assistant ? config('assistant.message_chars') : config('limits.chat_message_chars');

        return ['body' => ['required', 'string', "max:{$max}"]];
    }

    public function body(): string
    {
        return trim($this->validated('body'));
    }

    public function conversation(): Conversation
    {
        return $this->edited()?->conversation ?? $this->namedConversation();
    }

    /** The message being reworded (none while writing a new one) */
    public function edited(): ?Message
    {
        return $this->namedMessage();
    }
}
