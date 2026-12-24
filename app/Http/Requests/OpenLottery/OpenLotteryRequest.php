<?php

namespace App\Http\Requests\OpenLottery;

use App\Models\OpenLottery;
use Illuminate\Foundation\Http\FormRequest;

/** Creating an open lottery: what it is called, what it shares out, and which items, if any yet */
class OpenLotteryRequest extends FormRequest
{
    public function rules(): array
    {
        $many = ['nullable', 'array', 'max:' . config('limits.open_lottery.items')];

        // How many first, on its own: a rule on each item (distinct compares each with every
        // other) would read them all, however many anyone sent
        if (is_array($this->input('items')) && count($this->input('items')) > config('limits.open_lottery.items')) {
            return ['items' => $many];
        }

        return [
            'name'       => ['required', 'string', 'min:2', 'max:' . OpenLottery::LENGTHS['name']],
            'items_name' => ['required', 'string', 'min:2', 'max:' . OpenLottery::LENGTHS['items_name']],
            'items'      => $many,
            'items.*'    => ['required', 'string', 'max:' . OpenLottery::LENGTHS['item'], 'distinct:ignore_case'],
        ];
    }
}
