<?php

namespace App\Http\Controllers\Manage;

use App\Http\Controllers\Controller;
use App\Http\Requests\FamilyRequest;
use App\Http\Requests\NewFamilyRequest;
use App\Models\Family;
use App\Models\Project;
use App\Services\FamilyService;
use Illuminate\Http\RedirectResponse;

/**
 * Registering, changing and removing families: admin tools on the families pages everyone
 * uses.
 */
class FamilyController extends Controller
{
    public function __construct(private FamilyService $families)
    {
    }

    public function store(NewFamilyRequest $request, Project $project): RedirectResponse
    {
        $family = $this->families->register($project, $request->family(), $request->person(), $request->user());

        return to_route('families.index', ['family' => $family->id])->with('success', __('flash.family_created'));
    }

    public function update(FamilyRequest $request, Project $project, Family $family): RedirectResponse
    {
        $this->families->change($family->setRelation('project', $project), $request->validated());

        return to_route('families.index', ['family' => $family->id])->with('success', __('flash.family_updated'));
    }

    public function destroy(Project $project, Family $family): RedirectResponse
    {
        $this->families->archive($family->setRelation('project', $project));

        return to_route('families.index')->with('success', __('flash.family_deleted'));
    }
}
