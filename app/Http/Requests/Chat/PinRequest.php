<?php

namespace App\Http\Requests\Chat;

use App\Models\Conversation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** A conversation of this chat pinned or unpinned, by someone who reads it */
class PinRequest extends FormRequest
{
    use InThisChat;

    public function authorize(): bool
    {
        Gate::authorize('readChat', $this->conversation());

        return true;
    }

    public function rules(): array
    {
        return ['pinned' => ['required', 'boolean']];
    }

    public function conversation(): Conversation
    {
        return $this->namedConversation();
    }

    public function pinned(): bool
    {
        return $this->boolean('pinned');
    }
}
