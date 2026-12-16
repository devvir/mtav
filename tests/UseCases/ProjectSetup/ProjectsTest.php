<?php

use App\Http\Props\ProjectSwitcherProps;
use App\Models\Project;
use App\Models\User;

/**
 * Anyone with an account starts projects, which work within limits until a
 * superadmin approves them. Projects a superadmin starts are approved at once.
 */

function projectData(array $overrides = []): array
{
    return [
        'name'         => 'Cooperativa Las Acacias',
        'description'  => 'Forty units in two buildings',
        'organization' => 'FUCVAM',
        ...$overrides,
    ];
}

function theNewProject(): ?Project
{
    return Project::firstWhere('name', 'Cooperativa Las Acacias');
}

describe('Someone who signed up', function () {
    beforeEach(fn () => $this->person = aUser());

    it('starts a project, becoming its admin; it awaits approval', function () {
        $this->as($this->person)->post(route('projects.store'), projectData())->assertSessionHasNoErrors();

        expect(theNewProject())->not->toBeNull()
            ->isApproved()->toBeFalse()
            ->and($this->person->fresh()->manages(theNewProject()))->toBeTrue()
            ->and(theNewProject()->lottery)->not->toBeNull()
            ->and(theNewProject()->plan)->not->toBeNull();
    });

    it('asks a superadmin to approve the project, who is told about it', function () {
        $superadmin = aSuperadmin();
        $project = anUnapprovedProject($this->person);

        $this->as($this->person, $project)->post(route('manage.approval.request'))->assertSessionHasNoErrors();

        expect($project->fresh()->approval_requested_at)->not->toBeNull();

        $seen = $this->as($superadmin)->get(route('notifications.index'))->inertiaProps('notifications.data');

        expect(collect($seen)->pluck('title'))->toContain(__('notifications.approval_requested_title'));
    });

    it('cannot approve their own project', function () {
        $project = anUnapprovedProject($this->person);

        expect($this->as($this->person, $project)->put(route('admin.projects.approve', $project)))->toBeDenied();

        expect($project->fresh()->isApproved())->toBeFalse();
    });

    it('starts only a few projects while none is approved', function () {
        for ($i = 0; $i < config('limits.unapproved_projects_per_user'); $i++) {
            anUnapprovedProject($this->person);
        }

        expect($this->as($this->person)->post(route('projects.store'), projectData()))->toBeDenied();

        expect(theNewProject())->toBeNull();
    });

    it('needs a verified email to start a project', function () {
        $unverified = User::factory()->unverified()->create();

        $this->as($unverified)->post(route('projects.store'), projectData());

        expect(theNewProject())->toBeNull();
    });

    it('can use a name another project has', function () {
        $other = aProject(['name' => 'Cooperativa Las Acacias']);

        $this->as($this->person)->post(route('projects.store'), projectData())->assertSessionHasNoErrors();

        expect(Project::where('name', 'Cooperativa Las Acacias')->whereKeyNot($other->id)->sole()->organization)->toBe('FUCVAM');
    });

    it('can rename theirs to a name another project has', function () {
        aProject(['name' => 'Cooperativa Las Acacias']);
        $mine = aProject(['name' => 'Otra']);

        $this->as(anAdminOf($mine), $mine)->put(route('manage.settings.update'), projectData())->assertSessionHasNoErrors();

        expect($mine->fresh()->name)->toBe('Cooperativa Las Acacias');
    });
});

describe('A superadmin', function () {
    it('finds every project among their own, and in the switcher, as one who manages it', function () {
        $first = aProject(['name' => 'Cooperativa Uno']);
        $second = aProject(['name' => 'Cooperativa Dos']);
        $page = $this->as(aSuperadmin())->get(route('projects.index'));

        expect(collect($page->inertiaProps('projects'))->pluck('name')->all())->toContain('Cooperativa Uno', 'Cooperativa Dos');
        expect(collect($page->inertiaProps('projects'))->pluck('id')->all())->toContain($first->id, $second->id);
        expect(collect($this->as(aSuperadmin())->get(route('projects.show', $first))->inertiaProps('projects'))->every('is_admin'))->toBeTrue();
    });

    beforeEach(fn () => $this->superadmin = aSuperadmin());

    it('starts an approved project', function () {
        $this->as($this->superadmin)->post(route('projects.store'), projectData(['first_admin_email' => 'first@example.com']))->assertSessionHasNoErrors();

        expect(theNewProject()->isApproved())->toBeTrue();
    });

    it('has to say who its first admin is', function () {
        $this->as($this->superadmin)->post(route('projects.store'), projectData())->assertSessionHasErrors('first_admin_email');

        expect(App\Models\Project::count())->toBe(0);
    });

    it('leaves no project behind when the first admin\'s invitation is refused', function () {
        aUser(['email' => 'blocked@example.com', 'blocked_at' => now()]);

        $this->as($this->superadmin)->post(route('projects.store'), projectData(['first_admin_email' => 'blocked@example.com']))
            ->assertSessionHasErrors('first_admin_email');

        expect(App\Models\Project::count())->toBe(0);
    });

    it('tells superadmins of a new project only once it stands', function () {
        aUser(['email' => 'blocked@example.com', 'blocked_at' => now()]);
        Illuminate\Support\Facades\Event::fake([App\Events\NotificationSent::class]);

        $this->as($this->superadmin)->post(route('projects.store'), projectData(['first_admin_email' => 'blocked@example.com']));

        Illuminate\Support\Facades\Event::assertNotDispatched(App\Events\NotificationSent::class);

        $this->as($this->superadmin)->post(route('projects.store'), projectData(['first_admin_email' => 'first@example.com']))
            ->assertSessionHasNoErrors();

        expect(App\Models\Notification::where('type', App\Enums\NotificationType::RESOURCE_CREATED)->count())->toBe(1);
        Illuminate\Support\Facades\Event::assertDispatched(App\Events\NotificationSent::class);
    });

    it('takes no place in it: its first admin is invited', function () {
        $this->as($this->superadmin)->post(route('projects.store'), projectData(['first_admin_email' => 'first@example.com']))->assertSessionHasNoErrors();

        expect(theNewProject()->memberships()->count())->toBe(0)
            ->and(theNewProject()->invitations()->pending()->value('email'))->toBe('first@example.com');
    });

    it('may invite its first admin instead', function () {
        Illuminate\Support\Facades\Notification::fake();

        $this->as($this->superadmin)->post(route('projects.store'), projectData(['first_admin_email' => 'first@example.com']))
            ->assertSessionHasNoErrors();

        expect(theNewProject()->invitations()->sole())->email->toBe('first@example.com')->is_admin->toBeTrue()
            ->and(theNewProject()->admins()->count())->toBe(0);
    });

    it('approves a project, and its people are told', function () {
        $project = anUnapprovedProject();
        $member = aMemberOf(aFamily($project));

        $this->as($this->superadmin, $project)->put(route('admin.projects.approve', $project))->assertSessionHasNoErrors();

        expect($project->fresh()->isApproved())->toBeTrue();

        $seen = $this->as($member)->get(route('notifications.index'))->inertiaProps('notifications.data');

        expect(collect($seen)->pluck('title'))->toContain(__('notifications.project_approved_title'));
    });

    it('sees every project on the platform in the console', function () {
        $project = anUnapprovedProject();

        $listed = $this->as($this->superadmin)->get(route('admin.projects.index'))->inertiaProps('projects.data');

        expect(collect($listed)->pluck('id'))->toContain($project->id);
    });
});

describe('An admin', function () {
    beforeEach(function () {
        $this->project = aProject();
        $this->admin = anAdminOf($this->project);
    });

    it('sees on the project\'s home what is left to set up, step by step', function () {
        $setup = fn () => deferredProp(
            $this->as($this->admin, $this->project)->get(route('projects.show', $this->project)),
            'setup',
        );

        expect($setup())->toMatchArray(['unit_types' => false, 'units' => false]);

        $type = aUnitType($this->project);
        aUnit($type);
        aFamily($this->project, $type);

        expect($setup())->toMatchArray(['unit_types' => true, 'units' => true, 'families' => true]);
    });

    it('changes the details of a project they manage', function () {
        $this->as($this->admin, $this->project)
            ->put(route('manage.settings.update'), projectData(['name' => 'Renamed']))
            ->assertSessionHasNoErrors();

        expect($this->project->fresh()->name)->toBe('Renamed');
    });

    it('cannot change a project they do not manage', function () {
        $other = aProject(['name' => 'Original']);

        expect($this->as($this->admin, $other)->put(route('manage.settings.update'), projectData(['name' => 'Hijacked'])))
            ->toBeDenied();

        expect($other->fresh()->name)->toBe('Original');
    });

    it('deletes a project only by typing its name', function () {
        $this->as($this->admin, $this->project)
            ->delete(route('manage.settings.destroy'), ['confirmation' => 'wrong'])
            ->assertSessionHasErrors('confirmation');

        expect(Project::find($this->project->id))->not->toBeNull();

        $this->as($this->admin, $this->project)->delete(route('manage.settings.destroy'), ['confirmation' => $this->project->name]);

        expect(Project::find($this->project->id))->toBeNull();
    });

    it('lands on the project they manage after signing in', function () {
        $this->as($this->admin)->get(route('home'))->assertRedirect(route('projects.show', $this->project));
    });
});

describe('A member', function () {
    it('follows the road to the lottery, as the whole community does', function () {
        $project = aProject();
        $member = aMemberOf(aFamily($project));

        $home = $this->as($member, $project)->get(route('projects.show', $project));

        expect(deferredProp($home, 'setup'))->toHaveKey('lottery');
    });

    it('cannot change the project', function () {
        $project = aProject(['name' => 'Original']);
        $member = aMemberOf(aFamily($project));

        expect($this->as($member, $project)->put(route('manage.settings.update'), projectData(['name' => 'Changed'])))
            ->toBeDenied();

        expect($project->fresh()->name)->toBe('Original');
    });

    it('sees the project dashboard', function () {
        $project = aProject();
        $member = aMemberOf(aFamily($project));

        $this->as($member, $project)->get(route('projects.show'))->assertOk();
    });
});

it('keeps the message of an action through the landing redirect', function () {
    $person = aUser();

    $this->as($person)->withSession(['success' => 'Welcome!'])->get(route('home'))
        ->assertRedirect(route('projects.index'));

    $this->as($person)->get(route('projects.index'))->assertSessionHas('success', 'Welcome!');
});

it('paints the project\'s home at once, its parts following', function () {
    $project = aProject();
    $admin = anAdminOf($project);
    aUnit(aUnitType($project), ['identifier' => 'A-101']);

    $home = $this->as($admin, $project)->get(route('projects.show', $project));

    expect(inertiaProps($home))->not->toHaveKeys(['setup', 'events', 'media', 'community', 'units'])
        ->and(deferredProp($home, 'units')[0]['units'][0]['identifier'])->toBe('A-101');
});

it('does not ask for as many units as families on the way to the lottery: it runs unbalanced too', function () {
    $project = aProject();
    $type = aUnitType($project);
    aUnit($type);
    aUnit($type);
    aMemberOf(aFamily($project, $type));

    $setup = app(App\Services\ProjectService::class)->setupChecklist($project);

    expect($setup)->not->toHaveKey('balanced')
        ->and($setup)->toMatchArray(['unit_types' => true, 'units' => true, 'families' => true]);
});

it('frames its pages on wide screens, by default, or not, as the deployment says', function () {
    $this->get(route('login'))->assertSee('data-layout="contained"', false);

    config(['app.layout' => 'wide']);
    $this->get(route('login'))->assertSee('data-layout="wide"', false);
});

it('says who administers each project in the list: only they hear it is limited', function () {
    $project = anUnapprovedProject();
    $admin = $project->admins()->first();
    $member = aMemberOf(aFamily($project));

    $of = fn ($user) => collect($this->as($user)->get(route('projects.index'))->inertiaProps('projects'))->firstWhere('id', $project->id);

    expect($of($admin)['is_admin'])->toBeTrue()
        ->and($of($member)['is_admin'])->toBeFalse();
});

describe('Projects of the same name', function () {
    beforeEach(function () {
        $this->one = aProject(['name' => 'Las Acacias', 'organization' => 'FUCVAM']);
        $this->other = aProject(['name' => 'Las Acacias', 'organization' => 'FECOVI']);
        $this->person = anAdminOf($this->one, $this->other);
    });

    it('are told apart by their organization on the projects page and the switcher', function () {
        $page = $this->as($this->person)->get(route('projects.index'));

        expect(collect($page->inertiaProps('projects'))->pluck('organization')->sort()->values()->all())->toBe(['FECOVI', 'FUCVAM'])
            ->and(collect($page->inertiaProps('projects'))->pluck('name')->unique()->all())->toBe(['Las Acacias']);

        $switcher = $this->as($this->person)->get(route('projects.show', $this->one))->inertiaProps('projects');

        expect(collect($switcher)->pluck('organization')->sort()->values()->all())->toBe(['FECOVI', 'FUCVAM']);
    });

    it('are told apart in the directory', function () {
        $this->one->update(['listed' => true]);
        $this->other->update(['listed' => true]);
        aUnitType($this->one);
        aUnitType($this->other);

        $listing = $this->as(aUser())->get(route('directory.index'))->inertiaProps('listing');

        expect(collect($listing['data'] ?? $listing)->pluck('organization')->sort()->values()->all())->toBe(['FECOVI', 'FUCVAM']);
    });

    it('are told apart in the console', function () {
        $superadmin = aSuperadmin();

        expect(collect($this->as($superadmin)->get(route('admin.projects.index'))->inertiaProps('projects.data'))->pluck('organization')->filter()->sort()->values()->all())
            ->toBe(['FECOVI', 'FUCVAM']);

        $activity = $this->as($superadmin)->get(route('admin.activity.index'));

        expect(collect($activity->inertiaProps('projects'))->pluck('name')->sort()->values()->all())
            ->toBe(['Las Acacias · FECOVI', 'Las Acacias · FUCVAM'])
            ->and(collect($activity->inertiaProps('activity.data'))->pluck('project')->filter()->unique()->sort()->values()->all())
            ->toBe(['Las Acacias · FECOVI', 'Las Acacias · FUCVAM']);
    });

    it('still takes typing the name to delete one for good, and that one goes alone', function () {
        $superadmin = aSuperadmin();
        $this->withPasswordConfirmed();

        $this->as($superadmin)->delete(route('admin.projects.destroy', $this->one), ['confirmation' => 'las'])->assertSessionHasErrors('confirmation');
        expect($this->one->fresh())->not->toBeNull();

        $this->as($superadmin)->delete(route('admin.projects.destroy', $this->one), ['confirmation' => 'Las Acacias'])->assertSessionHasNoErrors();

        expect($this->one->fresh())->toBeNull()
            ->and($this->other->fresh())->not->toBeNull();
    });
});

describe('Starting projects unapproved', function () {
    beforeEach(function () {
        config()->set('limits.unapproved_projects_per_user', 2);
        $this->person = aUser();
    });

    it('counts a project deleted lately, so that starting and deleting cannot go on and on', function () {
        foreach (['First', 'Second'] as $name) {
            $this->as($this->person)->post(route('projects.store'), projectData(['name' => $name]))->assertSessionHasNoErrors();
            $project = Project::firstWhere('name', $name);
            $this->as($this->person, $project)->delete(route('manage.settings.destroy'), ['confirmation' => $name])->assertSessionHasNoErrors();
        }

        expect($this->as($this->person)->post(route('projects.store'), projectData()))->toBeDenied()
            ->and(theNewProject())->toBeNull();

        $this->travel(config('limits.removed_projects_count_hours') + 1)->hours();
        $this->as($this->person)->post(route('projects.store'), projectData())->assertSessionHasNoErrors();
    });

    it('counts again at the moment of starting: two at once cannot both pass', function () {
        anUnapprovedProject($this->person);
        // The other tap, starting its project between this one's first check and its start
        $started = false;
        Illuminate\Support\Facades\Gate::after(function () use (&$started) {
            if (! $started) {
                $started = true;
                anUnapprovedProject($this->person);
            }
        });

        expect($this->as($this->person)->post(route('projects.store'), projectData()))->toBeDenied()
            ->and(theNewProject())->toBeNull()
            ->and(Project::where('created_by', $this->person->id)->count())->toBe(2);
    });

    it('takes a few a minute at most', function () {
        config()->set('limits.unapproved_projects_per_user', 100);

        foreach (range(1, 5) as $i) {
            $this->as($this->person)->post(route('projects.store'), projectData(['name' => "Project {$i}"]))->assertSessionHasNoErrors();
        }

        // A form sent too often is answered on the page it came from
        $this->as($this->person)->post(route('projects.store'), projectData())->assertSessionHas('error', __('flash.too_many_attempts'));
        expect(theNewProject())->toBeNull();
    });
});

it('approves a project once: approving it again changes nothing and tells nobody again', function () {
    $project = anUnapprovedProject();
    $first = aSuperadmin();
    $second = User::factory()->superadmin()->create();

    $this->as($first)->put(route('admin.projects.approve', $project))->assertSessionHasNoErrors();
    $approvedAt = $project->fresh()->approved_at;
    $this->travel(1)->hour();
    $this->as($second)->put(route('admin.projects.approve', $project))->assertSessionHasNoErrors();

    expect($project->fresh())->approved_at->toEqual($approvedAt)->approved_by->toBe($first->id)
        ->and(App\Models\Notification::where('type', App\Enums\NotificationType::PROJECT_APPROVED)->count())->toBe(1);
});

it('keeps a project its lottery is running for, saying why', function () {
    $project = aProject();
    $admin = anAdminOf($project);
    aLotteryInProgress($project);

    $this->as($admin, $project)->delete(route('manage.settings.destroy'), ['confirmation' => $project->name])
        ->assertSessionHasErrors(['lottery' => __('lottery.running')]);

    expect(Project::find($project->id))->not->toBeNull();
});

it('gives a superadmin\'s switcher a few of the platform\'s projects, the one browsed and the one last browsed among them', function () {
    $projects = collect(range(1, ProjectSwitcherProps::SUPERADMIN_SHOWN + 3))->map(fn (int $n) => aProject(['name' => sprintf('Cooperativa %02d', $n)]));
    $superadmin = aSuperadmin();
    $switcher = fn (string $page) => collect($this->as($superadmin)->get($page)->inertiaProps('projects'));
    $first = $projects->take(ProjectSwitcherProps::SUPERADMIN_SHOWN)->pluck('id')->all();

    $browsed = $switcher(route('projects.show', $projects->last()));
    $framing = $switcher(route('profile.edit'));

    expect($browsed->pluck('id')->all())->toBe([...$first, $projects->last()->id])
        ->and($framing->pluck('id')->all())->toBe([...$first, $projects->last()->id])
        ->and($switcher(route('profile.edit'))->first())->toHaveKeys(['id', 'name', 'organization', 'features', 'is_admin']);
});
