<?php

use App\Models\Media;
use App\Models\User;
use App\Services\ConversationService;
use App\Services\MessageService;
use App\Services\ForumService;

/**
 * Nobody sees or reaches another project's data unless they take part in it.
 */

beforeEach(function () {
    $this->project = aProject();
    $this->member = aMemberOf(aFamily($this->project));
    $this->admin = anAdminOf($this->project);

    $this->other = aProject();
    $this->otherType = aUnitType($this->other);
    $this->otherFamily = aFamily($this->other, $this->otherType);
    $this->otherMember = aMemberOf($this->otherFamily);
    $this->otherUnit = aUnit($this->otherType);
    $this->otherEvent = anEvent($this->other);
});

dataset('outsiders', [
    'a member of another project' => fn () => $this->member,
    'an admin of another project' => fn () => $this->admin,
]);

it('hides another project\'s pages from :dataset', function ($user) {
    $pages = [
        route('projects.show', $this->other),
        route('families.show', [$this->other, $this->otherFamily]),
        route('people.index', $this->other),
        route('people.show', [$this->other, $this->otherMember]),
        route('units.show', [$this->other, $this->otherUnit]),
        route('events.show', [$this->other, $this->otherEvent]),
        route('lottery.show', $this->other),
    ];

    foreach ($pages as $page) {
        expect($this->as($user)->get($page))->toBeDenied();
    }
})->with('outsiders');

it('does not reach another project\'s records through their own project for :dataset', function ($user) {
    $pages = [
        route('families.show', [$this->project, $this->otherFamily]),
        route('people.show', [$this->project, $this->otherMember]),
        route('units.show', [$this->project, $this->otherUnit]),
        route('events.show', [$this->project, $this->otherEvent]),
    ];

    foreach ($pages as $page) {
        expect($this->as($user)->get($page))->toBeNotFound();
    }
})->with('outsiders');

it('does not reach another project\'s files, topics or conversations through their own project for :dataset', function ($user) {
    $owner = $this->otherMember;
    $file = Media::factory()->create(['project_id' => $this->other->id, 'owner_id' => $owner->id, 'thumbnail' => 'projects/0/preview.jpg']);
    $topic = app(ForumService::class)->open($this->other, $owner, 'Theirs', 'Theirs alone');
    $post = $topic->posts()->sole();
    $conversation = app(ConversationService::class)->start($this->other, $owner, [anAdminOf($this->other)->id]);
    $message = app(MessageService::class)->post($conversation, $owner, 'Between us');
    $as = fn () => $this->as($user, $this->project);

    foreach ([
        route('media.show', [$this->project, $file]),
        route('media.file', [$this->project, $file]),
        route('media.thumbnail', [$this->project, $file]),
        route('forum.show', [$this->project, $topic]),
        route('chat.show', [$this->project, $conversation]),
    ] as $page) {
        expect($as()->get($page))->toBeNotFound();
    }

    expect($as()->delete(route('media.destroy', [$this->project, $file])))->toBeNotFound()
        ->and($as()->post(route('forum.reply', [$this->project, $topic]), ['body' => 'Mine']))->toBeNotFound()
        ->and($as()->delete(route('forum.posts.destroy', [$this->project, $post])))->toBeNotFound()
        ->and($as()->post(route('chat.send', [$this->project, $conversation]), ['body' => 'Mine']))->toBeNotFound()
        ->and($as()->put(route('chat.messages.update', [$this->project, $message]), ['body' => 'Mine']))->toBeNotFound()
        ->and($as()->delete(route('chat.messages.destroy', [$this->project, $message])))->toBeNotFound()
        ->and($file->fresh())->not->toBeNull()
        ->and($message->fresh())->not->toBeNull()->body->toBe('Between us')
        ->and($topic->posts()->count())->toBe(1);
})->with('outsiders');

it('lists only the project\'s own members', function () {
    $listed = $this->as($this->admin, $this->project)->get(route('people.index'))->inertiaProps('people.data');

    expect(collect($listed)->pluck('id'))
        ->toContain($this->member->id)
        ->not->toContain($this->otherMember->id);
});

it('keeps contact details from fellow members, but shows them to admins', function () {
    $neighbour = aMemberOf(aFamily($this->project), ['email' => 'neighbour@example.com']);

    $details = route('people.index', [$this->project, 'person' => $neighbour->id]);
    $asMember = $this->as($this->member, $this->project)->get($details)->inertiaProps('person.person');
    $asAdmin = $this->as($this->admin, $this->project)->get($details)->inertiaProps('person.person');

    expect($asMember)->not->toHaveKey('email')
        ->and($asAdmin['email'])->toBe('neighbour@example.com');
});

it('opens someone\'s details over the people list, where their address leads', function () {
    $this->as($this->member, $this->project)
        ->get(route('people.show', $this->member))
        ->assertRedirect(route('people.index', ['person' => $this->member->id]));

    expect($this->as($this->member, $this->project)
        ->get(route('people.index', ['person' => $this->otherMember->id]))
        ->inertiaProps('person'))->toBeNull();
});

it('finds people by email only for admins, so that nobody learns who has an address', function () {
    config()->set('lists.whole', 0); // the server searches and filters (long lists)

    aMemberOf(aFamily($this->project), ['firstname' => 'Neighbour', 'email' => 'secret.neighbour@example.com']);
    $search = route('people.index', [$this->project, 'q' => 'secret.neighbour']);

    expect($this->as($this->member, $this->project)->get($search)->inertiaProps('people.data'))->toBeEmpty()
        ->and(collect($this->as($this->admin, $this->project)->get($search)->inertiaProps('people.data'))->pluck('name')->first())
        ->toStartWith('Neighbour');

    $families = route('families.index', [$this->project, 'q' => 'secret.neighbour']);
    expect($this->as($this->member, $this->project)->get($families)->inertiaProps('families.data'))->toBeEmpty();
});

it('finds families, members and admins in one search, from either page', function () {
    $family = aFamily($this->project, null, ['name' => 'Olivera']);
    $ana = aMemberOf($family, ['firstname' => 'Ana', 'lastname' => 'Olivera']);
    $admin = tap(anAdminOf($this->project))->update(['firstname' => 'Beatriz', 'lastname' => 'Olivera']);
    $found = fn (string $page) => $this->as($this->member, $this->project)->get(route($page, [$this->project, 'q' => 'Olivera']))->inertiaProps('found');

    foreach (['families.index', 'people.index'] as $page) {
        $groups = $found($page);
        expect(collect($groups['families'])->pluck('id')->all())->toBe([$family->id])
            ->and(collect($groups['members'])->pluck('id')->all())->toEqualCanonicalizing([$ana->id, $admin->id])
            ->and(collect($groups['admins'])->pluck('id')->all())->toBe([$admin->id]);
    }

    expect($this->as($this->member, $this->project)->get(route('people.index', $this->project))->inertiaProps('found'))->toBeNull();
});

it('finds by email in the one search only where the address is shown', function () {
    aMemberOf(aFamily($this->project), ['firstname' => 'Neighbour', 'email' => 'secret.neighbour@example.com']);
    $found = fn (User $viewer) => $this->as($viewer, $this->project)->get(route('people.index', [$this->project, 'q' => 'secret.neighbour']))->inertiaProps('found');

    expect($found($this->member))->toMatchArray(['families' => [], 'members' => [], 'admins' => []])
        ->and(collect($found($this->admin)['members'])->pluck('name')->first())->toStartWith('Neighbour')
        ->and(collect($found($this->admin)['families']))->toHaveCount(1);
});

it('filters people by family and role', function () {
    config()->set('lists.whole', 0); // the server searches and filters (long lists)

    $listed = function (string $list, array $query, string $key) {
        $response = $this->as($this->member, $this->project)->get(route($list, [$this->project, ...$query]));
        $response->assertOk();

        return collect($response->inertiaProps("{$key}.data"))->pluck('id')->all();
    };

    $family = $this->member->familyIn($this->project);

    expect($listed('people.index', ['family' => $family->id], 'people'))->toContain($this->member->id)
        ->not->toContain($this->admin->id)
        ->and($listed('people.index', ['admins' => 1], 'people'))->toBe([$this->admin->id]);
});

it('shows and finds the email and phone people choose to share, and admins see them all', function () {
    config()->set('lists.whole', 0); // the server searches and filters (long lists)

    $sharing = aMemberOf(aFamily($this->project), [
        'firstname' => 'Sharing', 'email' => 'open@example.com', 'phone' => '099 111 222', 'email_public' => true, 'phone_public' => true,
    ]);
    $private = aMemberOf(aFamily($this->project), ['firstname' => 'Private', 'email' => 'closed@example.com', 'phone' => '099 333 444']);
    $details = fn (User $viewer, User $person) => $this->as($viewer, $this->project)
        ->get(route('people.index', [$this->project, 'person' => $person->id]))->inertiaProps('person.person');
    $found = fn (User $viewer, string $q) => collect($this->as($viewer, $this->project)
        ->get(route('people.index', [$this->project, 'q' => $q]))->inertiaProps('people.data'))->pluck('id')->all();

    expect($details($this->member, $sharing))->toMatchArray(['email' => 'open@example.com', 'phone' => '099 111 222'])
        ->and($details($this->member, $private))->not->toHaveKeys(['email', 'phone'])
        ->and($details($this->admin, $private))->toMatchArray(['email' => 'closed@example.com', 'phone' => '099 333 444'])
        ->and($found($this->member, 'open@'))->toBe([$sharing->id])
        ->and($found($this->member, 'closed@'))->toBe([])
        ->and($found($this->admin, 'closed@'))->toBe([$private->id]);
});

it('shows an ID number to the project\'s admins and the person, never to other members', function () {
    $person = aMemberOf(aFamily($this->project), ['legal_id' => '1.234.567-8']);
    $details = fn (User $viewer) => $this->as($viewer, $this->project)
        ->get(route('people.index', [$this->project, 'person' => $person->id]))->inertiaProps('person.person');

    expect($details($this->admin))->toMatchArray(['legal_id' => '1.234.567-8'])
        ->and($details($person))->toMatchArray(['legal_id' => '1.234.567-8'])
        ->and($details($this->member))->not->toHaveKey('legal_id');
});

it('sends short lists whole, for the browser to search, without what the person may not see', function () {
    aMemberOf(aFamily($this->project), ['firstname' => 'Private', 'email' => 'closed@example.com']);

    $response = $this->as($this->member, $this->project)
        ->get(route('people.index', [$this->project, 'q' => 'nobody matches this']));

    expect($response->inertiaProps('whole'))->toBeTrue()
        ->and(collect($response->inertiaProps('people.data'))->count())->toBe($this->project->members()->count())
        ->and(collect($response->inertiaProps('people.data'))->pluck('email')->filter()->all())
        ->not->toContain('closed@example.com');
});
