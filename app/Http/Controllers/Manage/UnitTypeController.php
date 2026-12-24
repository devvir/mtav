<?php

namespace App\Http\Controllers\Manage;

use App\Http\Controllers\Controller;
use App\Http\Requests\UnitTypeRequest;
use App\Models\Project;
use App\Models\UnitType;
use App\Services\UnitService;
use Illuminate\Http\RedirectResponse;

/**
 * Adding, renaming and removing unit types: admin tools on the units page.
 */
class UnitTypeController extends Controller
{
    public function store(UnitTypeRequest $request, Project $project): RedirectResponse
    {
        $project->unitTypes()->create($request->validated());

        return back()->with('success', __('flash.unit_type_created'));
    }

    public function update(UnitTypeRequest $request, Project $project, UnitType $unitType): RedirectResponse
    {
        $unitType->update($request->validated());

        return back()->with('success', __('flash.unit_type_updated'));
    }

    public function destroy(Project $project, UnitType $unitType, UnitService $units): RedirectResponse
    {
        $units->removeType($unitType);

        return back()->with('success', __('flash.unit_type_deleted'));
    }
}
