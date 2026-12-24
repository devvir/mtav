<?php

namespace App\Http\Requests\Platform;

use App\Http\Requests\PersonRules;
use Illuminate\Foundation\Http\FormRequest;

/** A support account invited, on its address */
class SupportInvitationRequest extends FormRequest
{
    public function rules(): array
    {
        return ['email' => PersonRules::email()];
    }
}
