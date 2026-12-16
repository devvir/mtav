<?php

namespace App\Models;

use App\Enums\EventType;
use App\Enums\LotteryRunStatus;
use App\Enums\ProjectFeature;
use App\Models\Concerns\RecordsActivity;
use App\Support\Like;
use App\Support\Variant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A housing project. Until a superadmin approves it (trusts its managers), it works
 * within the limits in config/limits.php. Deleted once it has a history, it is archived
 * instead (soft deleted: gone for everyone but superadmins).
 */
class Project extends Model
{
    use RecordsActivity;
    use SoftDeletes;

    protected $fillable = [
        'name',
        'description',
        'organization',
        'listed',
        'open_to_join',
        'allows_guests',
        'feature_choices',
        'created_by',
        'approval_requested_at',
        'approved_at',
        'approved_by',
    ];

    protected $casts = [
        'listed'                => 'boolean',
        'open_to_join'          => 'boolean',
        'allows_guests'         => 'boolean',
        'feature_choices'       => 'array',
        'approval_requested_at' => 'datetime',
        'approved_at'           => 'datetime',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function archiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'archived_by');
    }

    /** @throws ValidationException when a Limited project holds all the families it may */
    public function ensureRoomForFamily(string $field): void
    {
        $max = $this->limit('families');

        if ($max !== null && $this->families()->count() >= $max) {
            throw ValidationException::withMessages([$field => __('validation.limit_families', ['max' => $max])]);
        }
    }

    /**
     * A change to what a lottery run decides from (rankings, units), with the project held
     * still as starting a run holds it: a run starting at the same moment comes wholly before
     * the change or wholly after it, so the change is in its manifest or refused.
     */
    public function holdingLottery(callable $change): mixed
    {
        return DB::transaction(function () use ($change) {
            self::whereKey($this->id)->lockForUpdate()->first();

            return $change();
        });
    }

    /**
     * Something that may take an admin away, with the project held still: two admins removing
     * each other at the same moment cannot both pass.
     *
     * @throws ValidationException when that person is its only admin
     */
    public function keepingAnAdmin(User $user, string $field, callable $change): mixed
    {
        return DB::transaction(function () use ($user, $field, $change) {
            self::whereKey($this->id)->lockForUpdate()->first();

            $admins = $this->admins()->pluck('users.id');

            if ($admins->count() === 1 && $admins->first() === $user->id) {
                throw ValidationException::withMessages([$field => __('validation.last_admin')]);
            }

            return $change();
        });
    }

    /**
     * Whether it has a history worth keeping for audits: other people took part (or were
     * invited), it held events (besides its lottery's own), shared files or ran its
     * lottery. A project its creator only set up has none, and is deleted for good.
     */
    public function hasHistory(): bool
    {
        return $this->memberships()->when($this->created_by, fn ($people, $creator) => $people->where('user_id', '!=', $creator))->exists()
            || $this->invitations()->exists()
            || $this->events()->withTrashed()->where('type', '!=', EventType::LOTTERY)->exists()
            || $this->media()->withTrashed()->exists()
            || $this->lotteryRuns()->exists();
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    /**
     * Everyone taking part in the project, whatever their role: admins, members of its
     * families, guests and newcomers (the glossary's people, not only its members).
     */
    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'memberships')
            ->withPivot('family_id', 'is_admin')
            ->withTimestamps();
    }

    public function admins(): BelongsToMany
    {
        return $this->members()->wherePivot('is_admin', true);
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(Invitation::class);
    }

    public function joinRequests(): HasMany
    {
        return $this->hasMany(JoinRequest::class);
    }

    /** Its name, with its organization to tell it from another of that name */
    public function label(): string
    {
        return collect([$this->name, $this->organization])->filter()->join(' · ');
    }

    public function families(): HasMany
    {
        return $this->hasMany(Family::class);
    }

    /**
     * Its families to choose from, by name, a repeated name telling who is in each
     *
     * @return list<array{id: int, name: string}>
     */
    public function familyChoices(): array
    {
        return Family::tellingApart($this->families()->alphabetically()->get(['id', 'name'])->toArray());
    }

    public function unitTypes(): HasMany
    {
        return $this->hasMany(UnitType::class);
    }

    public function units(): HasMany
    {
        return $this->hasMany(Unit::class);
    }

    public function plan(): HasOne
    {
        return $this->hasOne(Plan::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(Event::class);
    }

    /** Its forum's topics */
    public function topics(): HasMany
    {
        return $this->hasMany(Topic::class);
    }

    /** Every post of its forum (a post's address resolves through its project) */
    public function posts(): HasMany
    {
        return $this->hasMany(Post::class);
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class);
    }

    /** Every message of its chat (addresses of a message are scoped by it) */
    public function messages(): HasManyThrough
    {
        return $this->hasManyThrough(Message::class, Conversation::class);
    }

    /**
     * The lottery's schedule and description (an event of the project).
     */
    public function lottery(): HasOne
    {
        return $this->hasOne(Event::class)->where('type', EventType::LOTTERY);
    }

    public function lotteryRuns(): HasMany
    {
        return $this->hasMany(LotteryRun::class);
    }

    /**
     * The run that decided (or is deciding) the assignment, if any.
     */
    public function activeLotteryRun(): HasOne
    {
        return $this->hasOne(LotteryRun::class)
            ->whereIn('status', [LotteryRunStatus::RUNNING, LotteryRunStatus::COMPLETED])
            ->latestOfMany();
    }

    public function media(): HasMany
    {
        return $this->hasMany(Media::class);
    }

    /**
     * Whether someone new has a way to take part. With guests they always do; without, they
     * need a family, which takes unit types to choose from and a lottery yet to decide.
     * A list of projects asks it of each: withExists('unitTypes', 'activeLotteryRun') spares
     * the queries.
     */
    public function takesNewPeople(): bool
    {
        return $this->allows_guests || (($this->unit_types_exists ?? $this->unitTypes()->exists())
            && ! ($this->active_lottery_run_exists ?? $this->lotteryLocked()));
    }

    /** What the variant has of it, and then what the project chose where it may */
    public function hasFeature(ProjectFeature|string $feature): bool
    {
        $name = $feature instanceof ProjectFeature ? $feature->value : $feature;
        $spec = Variant::feature($name);

        if (! $spec || ($name === ProjectFeature::ASSISTANT->value && ! $this->hasFeature(ProjectFeature::CHAT))) {
            return false;
        }

        return $spec['configurable'] ? ($this->feature_choices[$name] ?? $spec['default']) : $spec['default'];
    }

    /** @return array<string, bool>  every feature, and whether this project has it */
    public function features(): array
    {
        return collect(ProjectFeature::cases())
            ->mapWithKeys(fn (ProjectFeature $feature) => [$feature->value => $this->hasFeature($feature)])
            ->all();
    }

    /**
     * Its admins want it listed, and the platform trusts them: a project nobody has
     * vetted yet is not shown to everyone.
     */
    public function isInDirectory(): bool
    {
        return $this->listed && $this->isApproved();
    }

    public function scopeInDirectory(Builder $query): void
    {
        $query->where('listed', true)->whereNotNull('approved_at');
    }

    /** The projects someone new has a way into, as takesNewPeople() says of one */
    public function scopeTakingNewPeople(Builder $query): void
    {
        $query->where(fn (Builder $q) => $q->where('allows_guests', true)
            ->orWhere(fn (Builder $q) => $q->has('unitTypes')->doesntHave('activeLotteryRun')));
    }

    public function isApproved(): bool
    {
        return (bool) $this->approved_at;
    }

    /**
     * A limit for unapproved projects (null: no limit).
     */
    public function limit(string $key): ?int
    {
        return $this->isApproved() ? null : config("limits.unapproved.{$key}");
    }

    /**
     * A run is being solved: who takes part, and what is given out, holds still until it
     * ends (what it decides from is what its audit recorded).
     *
     * @throws ValidationException
     */
    public function ensureLotteryNotRunning(): void
    {
        if ($this->lotteryRuns()->where('status', LotteryRunStatus::RUNNING)->exists()) {
            throw ValidationException::withMessages(['lottery' => __('lottery.running')]);
        }
    }

    public function familyJoinRequests(): HasMany
    {
        return $this->hasMany(FamilyJoinRequest::class);
    }

    /**
     * Whether preferences are locked: a lottery run is running or decided the assignment.
     */
    public function lotteryLocked(): bool
    {
        return $this->activeLotteryRun()->exists();
    }

    public function scopeAlphabetically(Builder $query): void
    {
        $query->orderBy('name');
    }

    public function scopeSearch(Builder $query, string $q): void
    {
        $query->whereLike('name', Like::containing($q));
    }

    /** Every project has its Community group, whether or not its chat is on */
    protected static function booted(): void
    {
        static::created(function (Project $project) {
            (new Conversation())->forceFill([
                'project_id'   => $project->id,
                'is_group'     => true,
                'is_community' => true,
            ])->save();
        });
    }
}
