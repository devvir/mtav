<?php

namespace App\Http\Props;

use App\Http\Resources\FamilyResource;
use App\Models\Family;
use App\Models\FamilyJoinRequest;
use App\Models\Project;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Finding one's family, or starting it: for someone not in one yet, or in the wrong one. Names
 * only: nobody's contact details, to someone who may not belong here.
 */
class OwnFamilyPageProps
{
    public function __construct(private Request $request)
    {
    }

    /** @return array<string, mixed> */
    public function of(Project $project, User $user): array
    {
        $own = $user->familyIn($project);
        $asked = FamilyJoinRequest::where('user_id', $user->id)->where('project_id', $project->id)->get();

        return [
            'types' => $user->can('createOwnFamily', $project)
                ? $project->unitTypes()->alphabetically()->get(['id', 'name'])
                : null,
            'families' => $project->families()->with('unitType:id,name', 'members:id,firstname,lastname')->alphabetically()->get()
                ->reject(fn (Family $family) => $family->is($own))
                ->values()
                ->map(fn (Family $family) => [
                    ...FamilyResource::make($family)->namesOnly()->resolve($this->request),
                    // What they asked of it, if anything
                    'request' => $asked->firstWhere('family_id', $family->id)?->only('id', 'declined_at'),
                ]),
            'own' => $own ? [
                'name'  => $own->name,
                'alone' => $own->memberships()->count() === 1,
            ] : null,
            'can_leave_family' => (bool) $own && ($project->allows_guests || $user->membershipIn($project)->is_admin),
            'locked'           => $project->lotteryLocked(),
        ];
    }
}
