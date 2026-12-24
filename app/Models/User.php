<?php

namespace App\Models;

use App\Models\Concerns\HasAvatar;
use App\Models\Concerns\RecordsActivity;
use App\Notifications\ResetPasswordNotification;
use App\Notifications\VerifyEmailNotification;
use App\Support\Like;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Notifications\Notification;

/**
 * A person with an account. What they may do in a project depends on their
 * Membership there; superadmins manage the whole platform.
 */
class User extends Authenticatable implements HasLocalePreference, MustVerifyEmail
{
    use RecordsActivity;
    use HasAvatar;
    use HasFactory;
    use Notifiable;

    /** Never the password nor whether the address was confirmed: those are set apart, on purpose (forceFill) */
    protected $fillable = [
        'email',
        'new_email',
        'firstname',
        'lastname',
        'phone',
        'email_public',
        'phone_public',
        'legal_id',
        'about',
        'locale',
        'avatar',
    ];

    protected $attributes = [
        'is_superadmin' => false,
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected $casts = [
        'blocked_at'        => 'datetime',
        'welcomed_at'       => 'datetime',
        'is_superadmin'     => 'boolean',
        'is_owner'          => 'boolean',
        'email_public'      => 'boolean',
        'phone_public'      => 'boolean',
        'password'          => 'hashed',
        'email_verified_at' => 'datetime',
    ];

    /** The chats and groups they are in */
    public function conversations(): BelongsToMany
    {
        return $this->belongsToMany(Conversation::class)->withPivot('read_up_to', 'pinned_at')->withTimestamps();
    }

    /** What they told the platform's team through the Assistant */
    public function reports(): HasMany
    {
        return $this->hasMany(Report::class);
    }

    /** The browsers and devices where they allowed notifications */
    public function pushSubscriptions(): HasMany
    {
        return $this->hasMany(PushSubscription::class);
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'memberships')
            ->withPivot('family_id', 'is_admin')
            ->withTimestamps();
    }

    public function media(): HasMany
    {
        return $this->hasMany(Media::class, 'owner_id');
    }

    /**
     * Events this user answered (attending or not).
     */
    public function rsvps(): BelongsToMany
    {
        return $this->belongsToMany(Event::class, 'event_rsvps')
            ->withPivot('attending')
            ->withTimestamps();
    }

    /**
     * The projects that are theirs to open: those they take part in, or every one for a
     * superadmin, who oversees them all (archived ones are gone either way)
     */
    public function reachableProjects(): Builder
    {
        return $this->isSuperadmin()
            ? Project::query()
            : Project::whereHas('memberships', fn (Builder $query) => $query->where('user_id', $this->id));
    }

    /** The language mail and notifications reach them in (null: the platform's) */
    public function preferredLocale(): ?string
    {
        return $this->locale;
    }

    /**
     * Mail goes to the account's address; a link confirming a new one goes to that one,
     * since receiving it is what proves owning it.
     */
    public function routeNotificationForMail(?Notification $notification = null): string
    {
        return $notification instanceof VerifyEmailNotification ? $notification->address($this) : $this->email;
    }

    public function isSuperadmin(): bool
    {
        return $this->is_superadmin;
    }

    /**
     * This user's membership in a project (memberships are loaded once per user).
     */
    public function membershipIn(Project|int $project): ?Membership
    {
        $projectId = $project instanceof Project ? $project->id : $project;

        return $this->memberships->firstWhere('project_id', $projectId);
    }

    /**
     * Whether the user takes part in the project (or oversees it as a superadmin).
     */
    public function canAccess(Project|int $project): bool
    {
        return $this->isSuperadmin() || (bool) $this->membershipIn($project);
    }

    /**
     * Whether the user may configure the project.
     */
    public function manages(Project|int $project): bool
    {
        return $this->isSuperadmin() || (bool) $this->membershipIn($project)?->is_admin;
    }

    /**
     * The family the user belongs to in a project, if any.
     */
    public function familyIn(Project|int $project): ?Family
    {
        return $this->membershipIn($project)?->family;
    }

    /**
     * Taking part with neither a family nor a role, where the project allows it. They are of
     * the community in all but ranking, inviting, and seeing people's contact details.
     */
    public function isGuestIn(Project $project): bool
    {
        return $this->isGuestOrNewcomerIn($project) && $project->allows_guests;
    }

    /** Let into a project without guests: they have to create their family, or be added to one */
    public function needsFamilyIn(Project $project): bool
    {
        return $this->isGuestOrNewcomerIn($project) && ! $project->allows_guests;
    }

    public function isBlocked(): bool
    {
        return (bool) $this->blocked_at;
    }

    public function scopeAlphabetically(Builder $query): void
    {
        $query->orderBy('firstname')->orderBy('lastname');
    }

    /** With their place in the project (and its family) loaded, as a list of people shows them */
    public function scopeWithMembershipIn(Builder $query, Project $project): void
    {
        $query->with(['memberships' => fn ($memberships) => $memberships->where('project_id', $project->id)->with('family:id,name')]);
    }

    /**
     * By name, and by email where the person shares it; by every email for whoever sees
     * them all (admins of the project, superadmins). A search never tells who has an
     * address they keep private.
     */
    public function scopeSearch(Builder $query, string $q, bool $byEmail = false, bool $nameOnly = false): void
    {
        $query->where(fn (Builder $query) => $query
            ->whereRaw("CONCAT_WS(' ', firstname, lastname) LIKE ?", [Like::containing($q)])
            ->unless($nameOnly, fn (Builder $query) => $query->orWhere(fn (Builder $query) => $query
                ->where('email', 'like', Like::containing($q))
                ->unless($byEmail, fn (Builder $query) => $query->where('email_public', true)))));
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new VerifyEmailNotification());
    }

    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new ResetPasswordNotification($token));
    }

    protected function name(): Attribute
    {
        return Attribute::get(fn () => trim("{$this->firstname} {$this->lastname}"));
    }

    protected function email(): Attribute
    {
        return Attribute::set(fn (string $value) => strtolower(trim($value)));
    }

    /** In the project, no admin, and not joined their family: a guest, or else a newcomer */
    private function isGuestOrNewcomerIn(Project $project): bool
    {
        $membership = $this->membershipIn($project);

        return $membership && ! $membership->family_id && ! $membership->is_admin;
    }
}
