<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\DevDeployRequest;
use App\Http\Requests\Platform\FreshDeployRequest;
use App\Http\Requests\Platform\ProductionDeployRequest;
use App\Http\Requests\Platform\RollbackRequest;
use App\Services\Delivery\GitHub;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * What each environment runs, and deploying: dev from any branch, production or sorteo from
 * main (after its approval on GitHub), any of them back to the release before, dev or staging
 * over from the demo data. GitHub runs each deploy; this only asks it to.
 */
class DeploymentController extends Controller
{
    public function __construct(private GitHub $github)
    {
    }

    public function index(): Response
    {
        return inertia('Platform/Deployments', [
            // GitHub answers in a few seconds: the page comes first
            'main'         => Inertia::defer(fn () => $this->read(fn () => $this->github->main())),
            'environments' => Inertia::defer(fn () => $this->read(fn () => $this->github->environments())),
            'branches'     => Inertia::defer(fn () => $this->read(fn () => $this->github->branches())),
            'runs'         => Inertia::defer(fn () => $this->read(fn () => $this->github->runs()->take(12)->values()->all())),
            'fresh'        => config('delivery.fresh'),
            'released'     => config('delivery.released'),
        ]);
    }

    public function dev(DevDeployRequest $request): RedirectResponse
    {
        return $this->dispatch('dev', $request->branch(), [], __('flash.deploy_dev', ['branch' => $request->branch()]));
    }

    /** Production, or another environment released from main (sorteo): production unless one is named */
    public function production(ProductionDeployRequest $request): RedirectResponse
    {
        $environment = $request->environment();

        return $this->dispatch('production', 'main', ['environment' => $environment, 'commit' => $request->commit()], __('flash.deploy_production', ['environment' => $environment]));
    }

    public function rollback(RollbackRequest $request): RedirectResponse
    {
        $environment = $request->environment();

        return $this->dispatch('rollback', 'main', ['environment' => $environment], __('flash.deploy_rollback', ['environment' => $environment]));
    }

    public function fresh(FreshDeployRequest $request): RedirectResponse
    {
        $environment = $request->environment();

        return $this->dispatch('fresh', 'main', ['environment' => $environment], __('flash.deploy_fresh', ['environment' => $environment]));
    }

    private function dispatch(string $kind, string $ref, array $inputs, string $done): RedirectResponse
    {
        try {
            $this->github->dispatch(GitHub::WORKFLOWS[$kind], $ref, $inputs);
        } catch (HttpClientException $e) {
            throw GitHub::refused($e);
        }

        return back()->with('success', $done);
    }

    /** What GitHub answered, or null when it did not (the page says so) */
    private function read(callable $ask): mixed
    {
        try {
            return $ask();
        } catch (\Throwable $e) {
            report($e);

            return null;
        }
    }
}
