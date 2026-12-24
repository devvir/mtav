<?php

namespace App\Http\Controllers\Manage;

use App\Http\Controllers\Controller;
use App\Http\Requests\UnitRequest;
use App\Http\Resources\PlanResource;
use App\Models\Project;
use App\Models\Unit;
use App\Services\UnitService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;

/**
 * Adding, changing and removing units: admin tools on the units pages.
 */
class UnitController extends Controller
{
    public function __construct(private UnitService $units)
    {
    }

    /** A new unit; answered with its shape to the plan editor, where it was drawn */
    public function store(UnitRequest $request, Project $project): RedirectResponse|JsonResponse
    {
        $item = $this->units->add($project, $request->validated(), $request->user());

        if ($request->wantsJson()) {
            return response()->json(['item' => PlanResource::item($item->load('unit.family'))], 201);
        }

        return to_route('units.index')->with('success', __('flash.unit_created'));
    }

    public function update(UnitRequest $request, Project $project, Unit $unit): RedirectResponse
    {
        $this->units->change($unit->setRelation('project', $project), $request->safe()->only('identifier', 'unit_type_id'));

        return to_route('units.index', ['unit' => $unit->id])->with('success', __('flash.unit_updated'));
    }

    public function destroy(Project $project, Unit $unit): RedirectResponse
    {
        $this->units->remove($unit->setRelation('project', $project));

        return to_route('units.index')->with('success', __('flash.unit_deleted'));
    }
}
