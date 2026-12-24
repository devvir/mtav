<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Http\Props\LotteryPageProps;
use App\Models\Family;
use App\Models\LotteryRun;
use App\Models\Project;
use App\Models\Unit;
use App\Services\Lottery\AuditArchive;
use App\Services\Lottery\Exceptions\LotteryExecutionException;
use App\Services\Lottery\PreferencesService;
use App\Services\Lottery\RunRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Inertia\Response;

/**
 * The lottery as people in the project live it: when it happens, their family's
 * ranking, the outcome, and every run (invalidated ones with their reason).
 */
class LotteryController extends Controller
{
    /** More units of one type than any cooperative has */
    private const MOST_RANKED = 1000;

    public function __construct(private PreferencesService $preferences)
    {
    }

    public function show(Request $request, Project $project, LotteryPageProps $page): Response
    {
        return inertia('Member/Lottery', $page->of($project, $request->user()));
    }

    /**
     * Any member of a family ranks the units of its type for the whole family.
     */
    public function rank(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('rankUnits', $project);

        // Its size first: a rule on each of them would read them all
        $request->validate(['preferences' => ['present', 'array', 'max:' . self::MOST_RANKED]]);
        $units = $request->validate(['preferences.*' => ['integer']])['preferences'] ?? [];

        try {
            $this->preferences->rank($request->user()->familyIn($project), $units);
        } catch (LotteryExecutionException $e) {
            return back()->with('error', $e->getUserMessage());
        }

        return back();
    }

    /**
     * A run's record, for anyone in the project: each family's unit and its place in the
     * family's ranking, and the record's fingerprint; a family also its own whole ranking.
     * Once the run is disclosed, every family's ranking, so that anyone can check the result.
     */
    public function record(Request $request, Project $project, LotteryRun $lotteryRun): Response
    {
        $record = new RunRecord($lotteryRun);
        abort_unless($record->exists(), 404);
        $family = $request->user()->familyIn($project);
        $summary = $record->summary();

        return inertia('Member/LotteryRecord', [
            'run' => [
                'id'           => $lotteryRun->id,
                'status'       => $lotteryRun->status->value,
                'started_at'   => $lotteryRun->started_at,
                'finished_at'  => $lotteryRun->finished_at,
                'by'           => $lotteryRun->starter?->name,
                'solver'       => $lotteryRun->solver,
                'discloses_at' => $lotteryRun->disclosesAt(),
                'disclosed'    => $record->disclosed(),
            ],
            ...$summary,
            'families' => Family::tellingApart($summary['families']),
            'own'      => $family ? [
                'id'      => $family->id,
                'ranking' => Unit::whereIn('id', $ids = $record->rankingOf($family->id))->pluck('identifier', 'id')
                    ->sortBy(fn ($identifier, $id) => array_search($id, $ids, true))->values(),
            ] : null,
            // The whole record: the admins' from the start, everyone's once disclosed
            'canDownload' => $this->mayDownload($request, $project, $record),
        ]);
    }

    /** Everything a run recorded, as written (addresses aside), as one JSON file */
    public function download(Request $request, Project $project, LotteryRun $lotteryRun): JsonResponse
    {
        $record = $this->wholeRecord($request, $project, $lotteryRun);

        return response()->json($record->full(), options: JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
            ->header('Content-Disposition', "attachment; filename=\"lottery-{$lotteryRun->uuid}.json\"");
    }

    /** The whole record as an archive an auditor can work with: the input, the models, each solve's files, the result, how rankings changed */
    public function audit(Request $request, Project $project, LotteryRun $lotteryRun): BinaryFileResponse
    {
        $this->wholeRecord($request, $project, $lotteryRun);

        return response()->download((new AuditArchive($lotteryRun))->write(), "lottery-{$lotteryRun->uuid}.zip", ['Content-Type' => 'application/zip'])
            ->deleteFileAfterSend();
    }

    /** The GLPK models the lottery is solved with, for anyone in the project, any time */
    public function models(Project $project): HttpResponse
    {
        $models = RunRecord::models();
        $text = collect($models)->map(fn (string $model, string $name) => "### {$name}\n\n{$model}")->implode("\n\n");

        return response($text, headers: [
            'Content-Type'        => 'text/plain; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="lottery-models.txt"',
        ]);
    }

    /** @throws \Symfony\Component\HttpKernel\Exception\HttpException when there is no record, or it is not theirs to have yet */
    private function wholeRecord(Request $request, Project $project, LotteryRun $lotteryRun): RunRecord
    {
        $record = new RunRecord($lotteryRun);
        abort_unless($record->exists(), 404);
        abort_unless($this->mayDownload($request, $project, $record), 403);

        return $record;
    }

    private function mayDownload(Request $request, Project $project, RunRecord $record): bool
    {
        return $request->user()->can('update', $project) || $record->disclosed();
    }
}
