<?php

namespace App\Http\Middleware;

use App\Models\Project;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * For routes under /projects/{project}: only people taking part in the project get
 * in (others see a 404, as if it did not exist). The project becomes the default
 * {project} parameter for every URL generated during the request, frontend included,
 * and the one the person's own pages (profile, notifications) keep in their frame. In a
 * project without guests, someone who has not joined their family creates it before anything else.
 */
class ResolveProject
{
    /** All there is for someone let into a project without guests, until they have a family */
    private const WITHOUT_FAMILY = ['family.create', 'families.store', 'family.requests.store', 'family.requests.destroy', 'membership.leave'];

    public function handle(Request $request, Closure $next): Response
    {
        $project = $this->project($request);

        abort_unless($request->user()?->canAccess($project), Response::HTTP_NOT_FOUND);

        Context::addHidden('project', $project);
        URL::defaults(['project' => $project->id]);
        $request->session()->put('last_project', $project->id);

        if ($request->user()->needsFamilyIn($project) && ! $request->routeIs(self::WITHOUT_FAMILY)) {
            return to_route('family.create', $project);
        }

        return $next($request);
    }

    /**
     * Bound by the route's action; one that does not ask for it (what the chat does alike in a
     * project and outside any, Chat\ChatActionsController) gets it here, by its id
     */
    private function project(Request $request): Project
    {
        $project = $request->route('project');

        if (! $project instanceof Project) {
            $project = Project::findOrFail($project);
            $request->route()->setParameter('project', $project);
        }

        return $project;
    }
}
