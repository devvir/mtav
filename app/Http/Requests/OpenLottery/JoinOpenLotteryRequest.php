<?php

namespace App\Http\Requests\OpenLottery;

use App\Models\OpenLottery;
use Illuminate\Foundation\Http\FormRequest;

/** Joining an open lottery: a name, nothing more */
class JoinOpenLotteryRequest extends FormRequest
{
    public function rules(): array
    {
        return ['name' => ['required', 'string', 'min:2', 'max:' . OpenLottery::LENGTHS['person']]];
    }
}
