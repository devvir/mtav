<?php

namespace App\Http\Requests\Lottery;

use App\Enums\LotteryRunStatus;
use App\Models\LotteryRun;
use Illuminate\Foundation\Http\FormRequest;

/** A run invalidated, with a reason everyone in the project reads */
class InvalidateRunRequest extends FormRequest
{
    /** Only a completed run is invalidated: any other is a conflict, whatever the reason */
    public function authorize(): bool
    {
        /** @var LotteryRun $run */
        $run = $this->route('lotteryRun');
        abort_unless($run->status === LotteryRunStatus::COMPLETED, 409);

        return true;
    }

    public function rules(): array
    {
        return ['reason' => ['required', 'string', 'between:10,1000']];
    }

    public function reason(): string
    {
        return $this->validated('reason');
    }
}
