<?php

namespace App\Http\Requests\OpenLottery;

use App\Http\OpenLottery\OpenLotteryVisitor;
use App\Models\OpenLottery;
use Illuminate\Foundation\Http\FormRequest;

/** An item its organizer adds to an open lottery */
class OpenLotteryItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (new OpenLotteryVisitor($this, $this->route('openLottery')))->organizes();
    }

    public function rules(): array
    {
        return ['name' => ['required', 'string', 'max:' . OpenLottery::LENGTHS['item']]];
    }
}
