<?php

namespace App\Http\Requests\Platform;

use App\Services\Delivery\GitHub;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Validation\Rule;

/** Dev, from one of the branches GitHub has */
class DevDeployRequest extends FormRequest
{
    public function rules(GitHub $github): array
    {
        try {
            $branches = $github->branches();
        } catch (HttpClientException $e) {
            throw GitHub::refused($e);
        }

        return ['branch' => ['required', 'string', Rule::in($branches)]];
    }

    public function branch(): string
    {
        return $this->validated('branch');
    }
}
