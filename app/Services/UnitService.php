<?php

namespace App\Services;

use App\Enums\NotificationType;
use App\Models\PlanItem;
use App\Models\Project;
use App\Models\Unit;
use App\Models\UnitType;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Admins add units (a type may be created on the way; each new unit lands on the plan), change
 * and remove them, and keep the types they come in. What a run decides from holds the lottery
 * still: a run starting at the same moment has the change, or it is refused.
 */
class UnitService
{
    public function __construct(private PlanService $plans, private NotificationService $notifications)
    {
    }

    /**
     * A new unit, on the plan where it was drawn, else next to the others.
     *
     * @param  array{identifier: string, unit_type_id?: int|string|null, new_unit_type?: array{name: string, description?: ?string}|null, polygon?: ?array, floor?: int|string|null}  $data
     *
     * @return PlanItem  Its shape on the plan
     *
     * @throws ValidationException when a run is being solved
     */
    public function add(Project $project, array $data, User $by): PlanItem
    {
        $item = $project->holdingLottery(function () use ($project, $data) {
            $project->ensureLotteryNotRunning();

            $typeId = ($data['new_unit_type'] ?? null)
                ? $project->unitTypes()->create($data['new_unit_type'])->id
                : ($data['unit_type_id'] ?? null);

            $unit = $project->units()->create([
                'identifier'   => $data['identifier'],
                'unit_type_id' => $typeId,
            ]);

            return $this->plans->place($unit, $data['polygon'] ?? null, (int) ($data['floor'] ?? 0));
        });

        $this->notifications->bundle($project, NotificationType::UNITS_ADDED, $by, route('units.index', $project));

        return $item;
    }

    /**
     * @param  array{identifier: string, unit_type_id: int|string}  $data
     *
     * @throws ValidationException when its type changes while a lottery stands
     */
    public function change(Unit $unit, array $data): void
    {
        $unit->project->holdingLottery(function () use ($unit, $data) {
            if ($unit->unit_type_id !== (int) $data['unit_type_id'] && $unit->project->lotteryLocked()) {
                throw ValidationException::withMessages(['unit_type_id' => __('lottery.locked')]);
            }

            $unit->update($data);
        });
    }

    /** @throws ValidationException when a run is being solved, or a family has it */
    public function remove(Unit $unit): void
    {
        $unit->project->holdingLottery(function () use ($unit) {
            $unit->project->ensureLotteryNotRunning();

            if ($unit->fresh()?->family_id) {
                throw ValidationException::withMessages(['unit' => __('validation.unit_assigned')]);
            }

            $unit->delete();
        });
    }

    /** @throws ValidationException while a unit or a family (archived too) has that type */
    public function removeType(UnitType $unitType): void
    {
        if ($unitType->isInUse()) {
            throw ValidationException::withMessages(['unit_type' => __('validation.unit_type_in_use')]);
        }

        $unitType->delete();
    }
}
