<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Any environment, back to the release before */
class RollbackRequest extends FormRequest
{
    public function rules(): array
    {
        return ['environment' => ['required', Rule::in(array_keys(config('delivery.environments')))]];
    }

    public function environment(): string
    {
        return $this->validated('environment');
    }
}
