<?php

namespace App\Http\Requests\Chat;

use App\Models\Conversation;
use App\Models\Message;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** Someone's own message in this chat deleted, while they still may */
class UnsendRequest extends FormRequest
{
    use InThisChat;

    public function authorize(): bool
    {
        Gate::authorize('unsendMessage', [Conversation::class, $this->message()]);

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
}
