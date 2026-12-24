<?php

namespace App\Http\Controllers\Manage;

use App\Http\Controllers\Controller;
use App\Http\Requests\Lottery\InvalidateRunRequest;
use App\Http\Requests\Lottery\RunLotteryRequest;
use App\Http\Requests\Lottery\ScheduleLotteryRequest;
use App\Models\LotteryRun;
use App\Models\Project;
use App\Services\Lottery\Exceptions\LotteryExecutionException;
use App\Services\Lottery\Exceptions\LotteryRequiresConfirmationException;
use App\Services\LotteryService;
use Illuminate\Http\RedirectResponse;

/**
 * Running the lottery: schedule it, check readiness, run it, and (exceptionally)
 * invalidate a run, with a reason everyone in the project reads.
 */
class LotteryController extends Controller
{
    public function __construct(private LotteryService $lottery)
    {
    }

    /**
     * Its date and description (the title is fixed), until it runs.
     */
    public function schedule(ScheduleLotteryRequest $request, Project $project): RedirectResponse
    {
        try {
            $this->lottery->schedule($project->lottery, $request->schedule());
        } catch (LotteryExecutionException $e) {
            return back()->with('error', $e->getUserMessage());
        }

        return back()->with('success', __('flash.lottery_scheduled'));
    }

    public function run(RunLotteryRequest $request, Project $project): RedirectResponse
    {
        try {
            $this->lottery->run($project, $request->user(), $request->options());
        } catch (LotteryRequiresConfirmationException $e) {
            return back()->with('confirm', ['option' => $e->option, 'message' => $e->getUserMessage()]);
        } catch (LotteryExecutionException $e) {
            return back()->with('error', $e->getUserMessage());
        }

        return back()->with('success', __('flash.lottery_started'));
    }

    public function invalidate(InvalidateRunRequest $request, Project $project, LotteryRun $lotteryRun): RedirectResponse
    {
        $this->lottery->invalidate($lotteryRun, $request->user(), $request->reason());

        return back()->with('success', __('flash.lottery_invalidated'));
    }
}
