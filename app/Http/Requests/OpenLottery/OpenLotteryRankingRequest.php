<?php

namespace App\Http\Requests\OpenLottery;

use App\Http\OpenLottery\OpenLotteryVisitor;
use App\Models\OpenLotteryParticipant;
use Illuminate\Foundation\Http\FormRequest;

/** Someone taking part ranks the items: their ids, most wanted first */
class OpenLotteryRankingRequest extends FormRequest
{
    private ?OpenLotteryVisitor $visitor = null;

    public function authorize(): bool
    {
        return $this->participant() !== null;
    }

    public function rules(): array
    {
        // How many first, on its own, as for the items of a new lottery
        if (is_array($this->input('ranking')) && count($this->input('ranking')) > config('limits.open_lottery.items')) {
            return ['ranking' => ['present', 'array', 'max:' . config('limits.open_lottery.items')]];
        }

        return ['ranking' => ['present', 'array'], 'ranking.*' => ['integer', 'distinct']];
    }

    /** Who ranks: whoever this browser takes part as */
    public function participant(): ?OpenLotteryParticipant
    {
        $this->visitor ??= new OpenLotteryVisitor($this, $this->route('openLottery'));

        return $this->visitor->takingPart();
    }
}
