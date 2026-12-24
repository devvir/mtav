<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** An environment that may start over from the demo data */
class FreshDeployRequest extends FormRequest
{
    public function rules(): array
    {
        return ['environment' => ['required', Rule::in(config('delivery.fresh'))]];
    }

    public function environment(): string
    {
        return $this->validated('environment');
    }
}
