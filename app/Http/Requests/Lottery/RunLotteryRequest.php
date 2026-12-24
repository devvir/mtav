<?php

namespace App\Http\Requests\Lottery;

use Illuminate\Foundation\Http\FormRequest;

/** Running the lottery, with the options an admin confirmed after being asked */
class RunLotteryRequest extends FormRequest
{
    public function rules(): array
    {
        return ['options' => ['array'], 'options.*' => ['string']];
    }

    /** @return list<string> */
    public function options(): array
    {
        return $this->validated('options') ?? [];
    }
}
