<?php

use App\Models\Invitation;
use App\Models\User;
use Illuminate\Support\Facades\Notification;

/**
 * People: invitations in every situation, roles, leaving.
 */

beforeEach(function () {
    Notification::fake();

    $this->project = aProject(['name' => 'Cooperativa Las Acacias']);
    $this->admin = anAdminOf($this->project);
    $this->family = aFamily($this->project, null, ['name' => 'García']);
});

it('invites a fellow admin, without a family', function () {
    $this->as($this->admin);

    visit(route('manage.invitations.index', $this->project))
        ->fill('email', 'pablo@example.com')
        ->check('is_admin')
        ->select('family_id', '')
        ->click('Send invite')
        ->assertSee('Invitation sent to pablo@example.com.')
        ->assertSee('pablo@example.com');

    expect(Invitation::sole())->is_admin->toBeTrue()->family_id->toBeNull();
});

it('invites into a family from its details, as one of its members and as an admin', function () {
    $this->as(aMemberOf($this->family));

    visit(route('families.index', [$this->project, 'family' => $this->family->id]))
        ->assertSee('Unit type:')
        ->click(inDialog('Invite a family member'))
        ->assertValue(inDialogField('email'), '')
        ->fill(inDialogField('email'), 'ana@example.com')
        ->click(inDialog('Send invite'))
        ->assertSee('Invitation sent to ana@example.com.')
        ->assertSee('Invite a family member');

    $other = aFamily($this->project, null, ['name' => 'Pérez']);
    $this->as($this->admin);

    visit(route('families.index', [$this->project, 'family' => $other->id]))
        ->assertDontSee('Invite a family member')
        ->click(inDialog('Invite a new member to this family'))
        ->fill(inDialogField('email'), 'luis@example.com')
        ->click(inDialog('Send invite'))
        ->assertSee('Invitation sent to luis@example.com.');

    expect(Invitation::orderBy('id')->pluck('family_id', 'email')->all())
        ->toBe(['ana@example.com' => $this->family->id, 'luis@example.com' => $other->id]);
});

it('withdraws an invitation, whose link then explains it is no longer valid', function () {
    $this->as($this->admin);

    visit(route('manage.invitations.index', $this->project))
        ->fill('email', 'ana@example.com')
        ->select('family_id', (string) $this->family->id)
        ->click('Send invite')
        ->click('[aria-label="Withdraw the invitation to ana@example.com"]')
        ->click(inDialog('Withdraw'))
        ->assertSee('The invitation was withdrawn.');

    $link = invitationLinkFor('ana@example.com');
    auth()->logout();

    visit($link)
        ->assertSee('This invitation is no longer valid')
        ->click('Go to sign in')
        ->assertPathIs('/login');
});

it('lets someone with an account join after signing in', function () {
    $ana = aUser(['email' => 'ana@example.com', 'password' => 'Ana-pass-1234']);
    $this->as($this->admin);

    visit(route('manage.invitations.index', $this->project))
        ->fill('email', 'ana@example.com')
        ->select('family_id', (string) $this->family->id)
        ->click('Send invite')
        ->assertSee('Invitation sent to ana@example.com.');

    $link = invitationLinkFor('ana@example.com');
    auth()->logout();
    visit(route('home'))->assertSee('Sign in');

    visit($link)
        ->assertSee('This invitation is for ana@example.com. Sign in with that account to accept it.')
        ->fill('email', 'ana@example.com')
        ->fill('password', 'Ana-pass-1234')
        ->click('[type="submit"]')
        ->assertSee('You are invited')
        ->click('Join Cooperativa Las Acacias')
        ->assertSee('Welcome to Cooperativa Las Acacias.');

    expect($ana->fresh()->familyIn($this->project)?->id)->toBe($this->family->id);
});

it('tells someone signed in as another person that the invitation is not theirs', function () {
    $this->as($this->admin);

    visit(route('manage.invitations.index', $this->project))
        ->fill('email', 'ana@example.com')
        ->select('family_id', (string) $this->family->id)
        ->click('Send invite');

    $this->as(aUser(['email' => 'someone.else@example.com']));

    visit(invitationLinkFor('ana@example.com'))
        ->assertSee('This invitation is for ana@example.com, but you are signed in as someone.else@example.com.')
        ->assertSee('Sign out to accept it');
});

it('accepts or declines invitations from the projects page', function () {
    $ana = aUser(['email' => 'ana@example.com']);
    $other = aProject(['name' => 'Cooperativa Los Ceibos']);
    app(\App\Services\InvitationService::class)->invite($this->project, $this->admin, ['email' => 'ana@example.com'], $this->family, false);
    app(\App\Services\InvitationService::class)->invite($other, anAdminOf($other), ['email' => 'ana@example.com'], aFamily($other), false);
    $this->as($ana);

    visit(route('projects.index'))
        ->assertSee('Invitations waiting for you')
        ->click('Decline')
        ->assertSee('Someone in the project would have to invite you again.')
        ->click(inDialog('Decline'))
        ->assertSee('You declined the invitation.')
        ->click('Join')
        ->assertSee('Welcome to');

    expect($ana->fresh()->memberships()->count())->toBe(1);
});

it('lets a member invite the rest of their family', function () {
    $member = aMemberOf($this->family);
    $this->as($member);

    visit(route('projects.show', $this->project))
        ->click('Invite a family member')
        ->assertSee('Invite the people of the García family')
        ->fill('email', 'cousin@example.com')
        ->click('Send invite')
        ->assertSee('Invitation sent to cousin@example.com.')
        ->assertSee('Waiting for an answer');

    expect(Invitation::sole()->family_id)->toBe($this->family->id);

    // Sent to the wrong address: withdrawn, its link no longer valid
    visit(route('invitations.index', $this->project))
        ->click('[aria-label="Withdraw the invitation to cousin@example.com"]')
        ->click(inDialog('Withdraw'))
        ->assertDontSee('cousin@example.com')
        ->assertNoSmoke();

    expect(Invitation::count())->toBe(0);
});

it('changes someone\'s family and role, keeping at least one admin', function () {
    $member = aMemberOf($this->family, ['firstname' => 'Ana', 'lastname' => 'García']);
    $other = aFamily($this->project, null, ['name' => 'Pérez']);
    $this->as($this->admin);

    visit(route('people.show', [$this->project, $member]))
        ->click('Change role or family')
        ->select('family_id', (string) $other->id)
        ->check('is_admin')
        ->click(inDialog('Save'))
        ->assertSee('Pérez family');

    expect($member->fresh()->membershipIn($this->project))
        ->family_id->toBe($other->id)
        ->is_admin->toBeTrue();

    // Admins are peers: the role is given up from one's own page, and never by the last admin
    $this->as($member->fresh());
    $this->admin->membershipIn($this->project)->delete();

    visit(route('people.show', [$this->project, $member]))
        ->assertSee('Give the admin role up')
        ->assertPresent('button[aria-disabled="true"]:has-text("Give the admin role up")')
        ->assertNoSmoke();

    expect($member->fresh()->membershipIn($this->project)->is_admin)->toBeTrue();
});

it('removes someone from the project', function () {
    $member = aMemberOf($this->family, ['firstname' => 'Ana', 'lastname' => 'García']);
    $this->as($this->admin);

    visit(route('people.show', [$this->project, $member]))
        ->click('Remove from the project')
        ->click(inDialog('Remove'))
        ->assertSee('The person was removed from the project.')
        ->assertPathIs(route('people.index', $this->project, absolute: false));

    expect($member->fresh()->canAccess($this->project))->toBeFalse();
});

it('shows members no tools to change or remove others', function () {
    $member = aMemberOf($this->family);
    $other = aMemberOf($this->family, ['firstname' => 'Bruno']);
    $this->as($member);

    visit(route('people.show', [$this->project, $other]))
        ->assertSee('Bruno')
        ->assertDontSee('Change role or family')
        ->assertDontSee('Remove from the project')
        ->navigate(route('people.index', $this->project))
        ->assertDontSee('Invite people');
});

it('lets a member leave the project', function () {
    $member = aMemberOf($this->family);
    $this->as($member);

    visit(route('people.show', [$this->project, $member]))
        ->click('Leave the project')
        ->click(inDialog('Leave the project'))
        ->assertSee('You left Cooperativa Las Acacias.');

    expect(User::find($member->id)->canAccess($this->project))->toBeFalse();
});

it('leads admins from the people to the invitations', function () {
    $this->as($this->admin);

    visit(route('people.index', $this->project))
        ->click('Invite people')
        ->assertPathIs(route('manage.invitations.index', $this->project, absolute: false));
});

it('leads someone from their own person page to their profile', function () {
    $member = aMemberOf($this->family);
    $this->as($member);

    visit(route('people.show', [$this->project, $member]))
        ->click('Edit your profile')
        ->assertPathIs(route('profile.edit', absolute: false));
});

it('shows the cooperative\'s people in one place, by family or everyone', function () {
    $project = aProject();
    $family = aFamily($project, null, ['name' => 'Rodríguez']);
    $member = aMemberOf($family, ['firstname' => 'Lucía', 'lastname' => 'Rodríguez']);
    $this->as($member);

    visit(route('projects.show', $project))
        ->click('.shell-sidebar >> text=People')
        ->assertPathIs("/projects/{$project->id}/families")
        ->assertSee('Rodríguez')
        ->click('.people-views >> text=Members')
        ->assertPathIs("/projects/{$project->id}/people")
        ->assertSee('Lucía Rodríguez')
        ->assertPresent('.shell-sidebar a[aria-current="page"], .shell-sidebar [data-active]')
        ->click('.people-views >> text=Families')
        ->assertPathIs("/projects/{$project->id}/families");
});

it('joins once however fast the button is tapped twice', function () {
    $ana = aUser(['email' => 'ana@example.com']);
    app(\App\Services\InvitationService::class)->invite($this->project, $this->admin, ['email' => 'ana@example.com'], $this->family, false);
    $this->as($ana);

    $page = visit(route('projects.index'));
    $page->script("() => {
        const join = document.querySelector('[aria-label^=\"Join\"]');
        join.click();
        setTimeout(() => join.click(), 30);
    }");

    $page->assertSee('Welcome to')
        ->assertPathIs("/projects/{$this->project->id}")
        ->assertNoSmoke();
});

it('keeps the invitation when declining is thought better of', function () {
    aUser(['email' => 'ana@example.com']);
    app(\App\Services\InvitationService::class)->invite($this->project, $this->admin, ['email' => 'ana@example.com'], $this->family, false);
    $this->as(\App\Models\User::firstWhere('email', 'ana@example.com'));

    visit(route('projects.index'))
        ->click('Decline')
        ->click(inDialog('Cancel'))
        ->assertSee('Invitations waiting for you');

    expect(\App\Models\Invitation::count())->toBe(1);
});

it('names whom each row\'s withdrawal is for', function () {
    foreach (['ana@example.com', 'luis@example.com'] as $email) {
        app(\App\Services\InvitationService::class)->invite($this->project, $this->admin, ['email' => $email], $this->family, false);
    }
    $this->as($this->admin);

    visit(route('manage.invitations.index', $this->project))
        ->assertPresent('[aria-label="Withdraw the invitation to ana@example.com"]')
        ->assertPresent('[aria-label="Withdraw the invitation to luis@example.com"]')
        ->assertNotPresent('[aria-label="Withdraw"]');
});
