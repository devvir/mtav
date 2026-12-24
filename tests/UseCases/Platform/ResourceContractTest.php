<?php

use App\Enums\LotteryRunStatus;
use App\Enums\NotificationTarget;
use App\Enums\NotificationType;
use App\Http\Resources\EventResource;
use App\Http\Resources\FamilyResource;
use App\Http\Resources\InvitationResource;
use App\Http\Resources\LotteryRunResource;
use App\Http\Resources\MediaResource;
use App\Http\Resources\MemberResource;
use App\Http\Resources\MessageResource;
use App\Http\Resources\NotificationResource;
use App\Http\Resources\PersonResource;
use App\Http\Resources\PlanResource;
use App\Http\Resources\ProjectResource;
use App\Http\Resources\UnitResource;
use App\Http\Resources\UnitTypeResource;
use App\Models\Media;
use App\Models\Notification;
use App\Services\ConversationService;
use App\Services\MessageService;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Str;

/**
 * What the server sends is what the frontend reads: each Resource's keys, with everything it
 * may carry loaded, are those of its sample in resources/js/types/resources.json, which tsc
 * checks against the TypeScript shapes (resources/js/tests/unit/resourceContract.test.ts).
 * Changing a Resource means changing its sample, and then its shape.
 */

const SAMPLES = 'resources/js/types/resources.json';

/** The keys of a sample, nested ones included (a list's by its first item) */
function shapeOf(mixed $value): mixed
{
    if (! is_array($value)) {
        return null;
    }

    if (array_is_list($value)) {
        return $value ? [shapeOf($value[0])] : [];
    }

    $shape = array_map(shapeOf(...), $value);
    ksort($shape);

    return $shape;
}

beforeEach(function () {
    $this->project = aProject();
    $this->admin = anAdminOf($this->project);
    $this->type = aUnitType($this->project, ['plan_width' => 4, 'plan_height' => 3]);
    $this->family = aFamily($this->project, $this->type);
    $this->member = aMemberOf($this->family, ['phone' => '099 123 456', 'legal_id' => '1.234.567-8']);
    $this->unit = aUnit($this->type, ['family_id' => $this->family->id]);
    Context::addHidden('project', $this->project);
    // Seen by an admin, who is shown everything (nested resources resolve on the app's request)
    request()->setUserResolver(fn () => $this->admin);
});

dataset('resources', [
    'ProjectResource'  => fn () => ProjectResource::make($this->project->fresh()->loadCount('members', 'families', 'units')),
    'MemberResource'   => fn () => MemberResource::make($this->member),
    'FamilyResource'   => fn () => FamilyResource::make($this->family->load('unitType', 'unit', 'members')->loadCount('members')),
    'UnitTypeResource' => fn () => UnitTypeResource::make($this->type->load('units', 'families')->loadCount('units', 'families')),
    'UnitResource'     => fn () => UnitResource::make($this->unit->load('type', 'family')),
    'EventResource'    => function () {
        $event = anEvent($this->project, ['allows_rsvp' => true, 'creator_id' => $this->admin->id]);
        $event->rsvps()->attach($this->member->id, ['attending' => true]);

        return EventResource::make($event->load('creator', 'rsvps'));
    },
    'MediaResource' => fn () => MediaResource::make(Media::factory()->create([
        'project_id' => $this->project->id, 'owner_id' => $this->member->id, 'thumbnail' => 'thumb.webp',
    ])->load('owner')),
    'InvitationResource' => fn () => InvitationResource::make($this->project->invitations()->create([
        'family_id'  => $this->family->id, 'email' => 'new@example.com', 'firstname' => 'Ana', 'token_hash' => Str::random(64),
        'invited_by' => $this->admin->id, 'expires_at' => now()->addDays(3),
    ])->fresh()->load('family', 'inviter')),
    'NotificationResource' => fn () => NotificationResource::make(Notification::create([
        'type' => NotificationType::FAMILIES_ADDED, 'target' => NotificationTarget::PROJECT, 'target_id' => $this->project->id,
        'data' => ['title' => 'notifications.families_added_title', 'message' => 'notifications.families_added_one', 'params' => [], 'url' => '/projects'],
    ])),
    'LotteryRunResource' => function () {
        $run = aLotteryInProgress($this->project);
        $run->forceFill([
            'status'         => LotteryRunStatus::INVALIDATED, 'started_by' => $this->admin->id, 'finished_at' => now(),
            'invalidated_at' => now(), 'invalidated_by' => $this->admin->id, 'invalidation_reason' => 'A family was missing',
        ])->save();

        return LotteryRunResource::make($run->load('starter', 'invalidator'));
    },
    'PlanResource'    => fn () => PlanResource::make($this->project->plan->load('items.unit.family')),
    'PersonResource'  => fn () => PersonResource::make($this->member),
    'MessageResource' => function () {
        $conversation = app(ConversationService::class)->start($this->project, $this->admin, [$this->member->id]);

        return MessageResource::make(app(MessageService::class)->post($conversation, $this->admin, 'Hello')->load('author'));
    },
]);

it('sends what the frontend reads', function (JsonResource $resource) {
    $name = class_basename($resource);
    $samples = json_decode(file_get_contents(base_path(SAMPLES)), true);
    $sent = json_decode(json_encode($resource->resolve(request())), true);

    expect($samples)->toHaveKey($name)
        ->and(shapeOf($sent))->toEqual(shapeOf($samples[$name]), "{$name} changed: its sample in " . SAMPLES . " is now\n" . json_encode($sent, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
})->with('resources');
