<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;

/** Closing an account for good (block), or opening it again */
class BlockAccountRequest extends FormRequest
{
    public function rules(): array
    {
        return ['block' => ['required', 'boolean']];
    }

    public function blocks(): bool
    {
        return $this->boolean('block');
    }
}
