<?php

namespace Tests;

use App\Http\Middleware\RequireOwner;
use App\Models\Project;
use App\Models\User;
use Illuminate\Contracts\Validation\UncompromisedVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\URL;

/**
 * Tests start from an empty schema (migrated once per run; each test runs inside a
 * rolled-back transaction that still fires after-commit callbacks) and build exactly
 * the data they need with the scenario builders in tests/Helpers/scenario.php.
 */
abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // The suite's deployment has its owner; the tests about owners start without one
        RequireOwner::$owned = true;
        // Whether a password leaked is never asked of the internet: no password has, unless a test says so
        $this->app->instance(UncompromisedVerifier::class, new class () implements UncompromisedVerifier {
            public function verify($data)
            {
                return true;
            }
        });
    }

    /**
     * Act as the given user (as the session guard would load them), optionally within
     * a project: like the app does, the project becomes the default {project} of URLs.
     */
    public function as(User $user, ?Project $project = null): static
    {
        $project && URL::defaults(['project' => $project->id]);

        return $this->actingAs(User::findOrFail($user->id));
    }

    /** As if they just gave their password: the console's gravest actions ask for it */
    public function withPasswordConfirmed(): static
    {
        return $this->withSession(['auth.password_confirmed_at' => time()]);
    }
}
