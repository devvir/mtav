<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;

/** The superadmin role taken away: it is only ever given by an invitation */
class SuperadminRequest extends FormRequest
{
    public function rules(): array
    {
        return ['grant' => ['bail', 'required', 'boolean', 'declined']];
    }

    public function messages(): array
    {
        return ['grant.declined' => __('validation.support_by_invitation')];
    }
}
