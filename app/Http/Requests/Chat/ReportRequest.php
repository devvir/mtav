<?php

namespace App\Http\Requests\Chat;

use App\Models\Message;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * Sending a report one of the Assistant's buttons offers: an answer of the Assistant, in this
 * chat, in a conversation theirs to read. Which button, by its place among them (`action`).
 */
class ReportRequest extends FormRequest
{
    use InThisChat;

    public function authorize(): bool
    {
        $message = $this->message();
        abort_unless($message->from_assistant && $message->conversation->is_assistant, 404);
        Gate::authorize('readChat', $message->conversation);

        return true;
    }

    public function rules(): array
    {
        return [];
    }

    public function message(): Message
    {
        return $this->namedMessage();
    }

    public function action(): int
    {
        return $this->integer('action');
    }
}
