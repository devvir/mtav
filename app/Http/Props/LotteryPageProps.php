<?php

namespace App\Http\Props;

use App\Enums\LotteryRunStatus;
use App\Http\Resources\EventResource;
use App\Http\Resources\FamilyResource;
use App\Http\Resources\LotteryRunResource;
use App\Http\Resources\PlanResource;
use App\Http\Resources\UnitResource;
use App\Models\Family;
use App\Models\Project;
use App\Models\UnitType;
use App\Models\User;
use App\Services\Lottery\PreferencesService;
use App\Services\ProjectService;
use App\Services\Queue\Workers;
use Inertia\Inertia;

/**
 * The lottery page, as someone in the project sees it: when it happens, their family's ranking,
 * the outcome, every run (invalidated ones with their reason) and, for admins, what it takes to
 * run it.
 */
class LotteryPageProps
{
    public function __construct(private PreferencesService $preferences, private ProjectService $projects)
    {
    }

    /** @return array<string, mixed> */
    public function of(Project $project, User $user): array
    {
        $family = $user->familyIn($project)?->load('unitType:id,name');
        $activeRun = $project->activeLotteryRun;
        // Every run's record, for everyone (invalidations are public) and for admins' tools alike
        $runs = LotteryRunResource::collection($project->lotteryRuns()->with('starter', 'invalidator')->latest('id')->get());

        return [
            'lottery' => EventResource::make($project->lottery),
            'status'  => $activeRun?->status->value,
            /** Whether the server can run it now (nothing works its queue: held, and said) */
            'runnable' => Workers::running(),
            /** A run under way: when it began and when it ends, for its progress */
            'pace' => $activeRun?->status === LotteryRunStatus::RUNNING
                ? ['started_at' => $activeRun->started_at, 'reveal_at' => $activeRun->reveal_at]
                : null,
            'runs' => $runs,
            /** Families see only their own ranking */
            'family' => $family ? FamilyResource::make($family) : null,
            /** Where the family's possible units are: after the page, it is not needed to rank */
            'plan'    => Inertia::defer(fn () => PlanResource::make($project->plan->load('items.unit.family'))),
            'ranking' => $family ? UnitResource::collection($this->preferences->ranking($family)) : null,
            /** Once decided, everyone sees which unit each family received */
            'assignment' => $activeRun?->status === LotteryRunStatus::COMPLETED ? $this->assignment($project) : null,
            'canRank'    => $user->can('rankUnits', $project) && ! $activeRun,
            'setup'      => Inertia::defer(fn () => $this->projects->setupChecklist($project)),
            // Admins run it from here: its readiness, every run's record
            'admin' => $user->can('update', $project) ? [
                // Waiting for someone invited: whether to run with them is for the admin to decide
                'families_without_people' => $project->families()->doesntHave('memberships')->alphabetically()->pluck('name'),
                'readiness'               => $project->unitTypes()->withCount('units', 'families')->alphabetically()->get()
                    ->map(fn (UnitType $type) => $type->only('id', 'name', 'units_count', 'families_count')),
                'runs' => $runs,
            ] : null,
        ];
    }

    /** @return list<array{id: int, name: string, unit: array{id: int, identifier: string}|null}> */
    private function assignment(Project $project): array
    {
        return Family::tellingApart($project->families()->with('unit:id,family_id,identifier')->alphabetically()->get()
            ->map(fn (Family $family) => ['id' => $family->id, 'name' => $family->name, 'unit' => $family->unit?->only('id', 'identifier')]));
    }
}
