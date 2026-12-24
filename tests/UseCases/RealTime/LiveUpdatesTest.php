<?php

use App\Enums\NotificationType;
use App\Events\NotificationSent;
use App\Events\ProjectChanged;
use App\Services\NotificationService;
use App\Services\ProjectService;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Event;

/**
 * Open pages follow what happens in a project without reloading: changes and
 * notifications are pushed to the project's channel, which only its people can join.
 */

beforeEach(function () {
    $this->project = aProject();
    $this->admin = anAdminOf($this->project);
    $this->member = aMemberOf(aFamily($this->project));
});

it('announces what changed in a project, and who changed it', function () {
    Event::fake([ProjectChanged::class]);

    $this->as($this->admin, $this->project)->post(route('manage.unit_types.store'), ['name' => 'Studio']);

    Event::assertDispatched(ProjectChanged::class, fn (ProjectChanged $event) => $event->projectId === $this->project->id
        && $event->resource === 'unit_types'
        && $event->action === 'created'
        && $event->by === $this->admin->id);
});

it('announces a change to every page but the one that made it, the person\'s other tabs included', function () {
    Event::fake([ProjectChanged::class]);

    $this->as($this->admin, $this->project)
        ->withHeader('X-Socket-ID', '1234.5678')
        ->post(route('manage.unit_types.store'), ['name' => 'Studio']);

    Event::assertDispatched(ProjectChanged::class, fn (ProjectChanged $event) => $event->socket === '1234.5678');
});

it('announces people joining under their page name', function () {
    Event::fake([ProjectChanged::class]);

    aMemberOf(aFamily($this->project));

    Event::assertDispatched(ProjectChanged::class, fn (ProjectChanged $event) => $event->resource === 'people');
});

it('pushes a project notification to the project channel', function () {
    Event::fake([NotificationSent::class]);
    $project = anUnapprovedProject();

    app(ProjectService::class)->approve($project, aSuperadmin());

    Event::assertDispatched(NotificationSent::class, fn (NotificationSent $event) => $event->broadcastOn()[0] instanceof PrivateChannel
        && $event->broadcastOn()[0]->name === "private-projects.{$project->id}");
});

it('lets only the project\'s people listen to it', function () {
    $outsider = aUser();
    $channel = Broadcast::driver()->getChannels()["projects.{id}"] ?? null;

    expect($channel)->not->toBeNull()
        ->and($channel($this->member, $this->project->id))->toBeTrue()
        ->and($channel($outsider, $this->project->id))->toBeFalse();
});

it('lets each person listen only to their own notifications', function () {
    $channel = Broadcast::driver()->getChannels()['users.{id}'];

    expect($channel($this->member, $this->member->id))->toBeTrue()
        ->and($channel($this->member, $this->admin->id))->toBeFalse();
});

it('lets only superadmins listen to the platform\'s notices', function () {
    $channel = Broadcast::driver()->getChannels()['superadmins'];

    expect($channel(aSuperadmin()))->toBeTrue()
        ->and($channel($this->admin))->toBeFalse()
        ->and($channel($this->member))->toBeFalse();
});

it('carries what open pages show of a notification, in every language, so none has to ask for it', function () {
    Event::fake([NotificationSent::class]);
    app(NotificationService::class)->bundle($this->project, NotificationType::FAMILIES_ADDED, 'families_added', $this->admin, route('families.index', $this->project));

    Event::assertDispatched(NotificationSent::class, function (NotificationSent $event) {
        $sent = $event->broadcastWith();

        return $sent['type'] === NotificationType::FAMILIES_ADDED->value
            && $sent['target'] === 'project'
            && $sent['by'] === $this->admin->id
            && $sent['again'] === false
            && $sent['url'] === $event->notification->data['url']
            && $sent['created_at'] === $event->notification->created_at->toJSON()
            && array_keys($sent['text']) === array_keys(config('app.locales'))
            && $sent['text']['es_UY'] === [
                'title'   => __('notifications.families_added_title', [], 'es_UY'),
                'message' => __('notifications.families_added_one', ['name' => $this->admin->name], 'es_UY'),
            ];
    });
});

it('says when a notification is sent again, unread again, rather than new', function () {
    Event::fake([NotificationSent::class]);
    $notifications = app(NotificationService::class);
    $url = route('families.index', $this->project);

    $notifications->bundle($this->project, NotificationType::FAMILIES_ADDED, 'families_added', $this->admin, $url);
    $notifications->bundle($this->project, NotificationType::FAMILIES_ADDED, 'families_added', $this->admin, $url);

    $sent = Event::dispatched(NotificationSent::class)->map(fn (array $args) => $args[0]->broadcastWith());
    expect($sent->pluck('again')->all())->toBe([false, true])
        ->and($sent->last()['text']['en']['message'])->toBe(__('notifications.families_added_many', ['name' => $this->admin->name, 'count' => '2'], 'en'));
});

it('takes sockets only from the app\'s own pages', function () {
    expect(config('reverb.apps.apps.0.allowed_origins'))->toBe([parse_url((string) env('APP_URL'), PHP_URL_HOST)])
        ->not->toContain('*');
});
