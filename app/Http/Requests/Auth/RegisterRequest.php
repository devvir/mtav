<?php

namespace App\Http\Requests\Auth;

use App\Http\Requests\PersonRules;
use App\Support\DemoSignIn;
use Illuminate\Foundation\Http\FormRequest;

/** Signing up: a name, an address (never a demo account's, where those are entered freely) and a password */
class RegisterRequest extends FormRequest
{
    public function rules(): array
    {
        return [...PersonRules::account(), 'email' => [...PersonRules::email(), ...DemoSignIn::refusedAddresses()]];
    }
}
