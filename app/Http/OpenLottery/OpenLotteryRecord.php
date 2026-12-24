<?php

namespace App\Http\OpenLottery;

use App\Enums\LotteryRunStatus;
use App\Models\LotteryRun;
use App\Models\OpenLottery;
use App\Models\OpenLotteryParticipant;
use App\Services\Lottery\RunRecord;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Cache;

/**
 * What anyone with an open lottery's link may check once it decided: every ranking, what each
 * got, the whole trail. A decided lottery never changes again: its record is built once, then
 * kept a day for whoever asks next.
 */
class OpenLotteryRecord
{
    private const KEPT_SECONDS = 86400;

    /**
     * The record, in JSON
     *
     * @throws ModelNotFoundException while it has not decided
     */
    public function json(OpenLottery $lottery): string
    {
        $run = $lottery->runs()->where('status', LotteryRunStatus::COMPLETED)->firstOrFail();

        return Cache::remember("open-lottery.record:{$run->uuid}", self::KEPT_SECONDS, fn () => json_encode(
            $this->of($lottery, $run),
            JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR,
        ));
    }

    /** @return array<string, mixed> */
    private function of(OpenLottery $lottery, LotteryRun $run): array
    {
        return [
            'lottery'     => $lottery->only('name', 'items_name'),
            'run'         => $run->uuid,
            'finished'    => $run->finished_at,
            'solver'      => $run->solver,
            'fingerprint' => (new RunRecord($run))->fingerprint(),
            'people'      => $lottery->participants()->with(['ranking:open_lottery_items.id,name', 'item:id,name'])->get()
                ->map(fn (OpenLotteryParticipant $person) => [
                    'name'    => $person->name,
                    'got'     => $person->item?->name,
                    'ranking' => $person->ranked_at ? $person->ranking->pluck('name') : null,
                ]),
            'audit' => $run->audits()->oldest('id')->get(['type', 'audit', 'created_at']),
        ];
    }
}
