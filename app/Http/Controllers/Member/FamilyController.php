<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Http\Props\OwnFamilyPageProps;
use App\Http\Requests\FamilyRequest;
use App\Http\Resources\FamilyResource;
use App\Http\Resources\UnitTypeResource;
use App\Models\Family;
use App\Models\Project;
use App\Services\ArchiveService;
use App\Services\FamilyService;
use App\Services\PeopleSearch;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Response;

class FamilyController extends Controller
{
    use Concerns\ShowsDetails;

    public function index(Request $request, Project $project, ArchiveService $archive, PeopleSearch $peopleSearch): Response
    {
        [$families] = $this->wholeOrPaged(
            $project->families()
                ->with('unitType:id,name', 'unit:id,family_id,identifier', 'members')
                ->withCount('members')
                ->alphabetically(),
            fn ($query) => $query
                ->when($request->q, fn ($q, $search) => $q->search($search, byEmail: $request->user()->can('update', $project), nameOnly: $request->user()->isGuestIn($project))),
            config('lists.per_page.families'),
        );

        return inertia('Member/Families/Index', [
            'families'  => FamilyResource::collection($families),
            'filters'   => ['q' => $request->q],
            'found'     => fn () => $request->filled('q') ? $peopleSearch->find($project, $request->user(), (string) $request->q) : null,
            'unitTypes' => $this->unitTypesFor($request, $project),
            // A family's details, shown over the list (?family=12)
            'family' => fn () => $this->familyShown($request, $project),
            // For those in it, who answer them: who asks to join, and who was declined
            'requests' => fn () => $this->requestsShown($request, $project),
            'archive'  => fn () => $archive->forPage($request, $project, 'families'),
            // Someone to bring an archived family back with
            'guests' => fn () => $request->user()->can('update', $project) && $request->boolean('archived')
                ? $project->memberships()->whereNull('family_id')->where('is_admin', false)->with('user:id,firstname,lastname,email')->get()
                    ->map(fn ($membership) => ['name' => $membership->user->name, 'email' => $membership->user->email])
                : [],
        ]);
    }

    /**
     * Finding one's family, or starting it: not joined yet (let in without guests it comes
     * first: ResolveProject brings them here), or joined in the wrong one.
     */
    public function create(Request $request, Project $project, OwnFamilyPageProps $page): Response
    {
        return inertia('Member/OwnFamily', $page->of($project, $request->user()));
    }

    /** Out of their family, staying in the project: where guests are welcome, and for admins */
    public function leave(Request $request, Project $project, FamilyService $families): RedirectResponse
    {
        $families->leave($request->user(), $project);

        return to_route('projects.show', $project)->with('success', __('flash.family_left'));
    }

    /** Someone taking part who has not joined their family here starts it, and is in it */
    public function store(FamilyRequest $request, Project $project, FamilyService $families): RedirectResponse
    {
        $this->authorize('createOwnFamily', $project);

        $families->start($request->user(), $project, $request->validated());

        return to_route('projects.show', $project)->with('success', __('flash.family_created'));
    }

    /** A family's details open over the list: its address leads there */
    public function show(Project $project, Family $family): RedirectResponse
    {
        return to_route('families.index', ['family' => $family->id]);
    }

    /** For admins, who register and edit families here: the types a family can have */
    private function unitTypesFor(Request $request, Project $project)
    {
        return $request->user()->can('update', $project)
            ? UnitTypeResource::collection($project->unitTypes()->alphabetically()->get())
            : null;
    }
}
