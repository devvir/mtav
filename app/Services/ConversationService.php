<?php

namespace App\Services;

use App\Enums\ProjectFeature;
use App\Models\Conversation;
use App\Models\Project;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A chat's conversations: two people have one; a group, as many as its people want, named and
 * joined by more of them; and each person's with the Assistant. People pin them and leave
 * groups. What is written in them, MessageService.
 */
class ConversationService
{
    /**
     * With one other person, their conversation (started, or the one they already have);
     * with more, a new group
     *
     * @param list<int> $people  the others, all of the project
     *
     * @throws ValidationException when someone is not of the project
     */
    public function start(Project $project, User $by, array $people, ?string $title = null): Conversation
    {
        $others = $this->ofProject($project, array_diff($people, [$by->id]));

        if (count($others) === 1) {
            $pair = Conversation::pairOf($by->id, $others[0]);
            $existing = Conversation::where('project_id', $project->id)->where('pair', $pair)->first();
            if ($existing) {
                return $existing;
            }
        }

        $group = count($others) > 1;
        if ($group) {
            $this->ensureRoomForAGroup($project, [$by->id, ...$others], $by);
        }

        try {
            return DB::transaction(function () use ($project, $by, $others, $title, $group) {
                $conversation = new Conversation(['title' => $group ? ($title ?: null) : null]);
                $conversation->forceFill([
                    'project_id' => $project->id,
                    'created_by' => $by->id,
                    'is_group'   => $group,
                    'pair'       => $group ? null : Conversation::pairOf($by->id, $others[0]),
                ])->save();
                $conversation->participants()->attach([$by->id, ...$others]);

                return $conversation;
            });
        } catch (UniqueConstraintViolationException $taken) {
            // Both of them just started it: theirs is the one that got there first
            return Conversation::where('project_id', $project->id)->where('pair', Conversation::pairOf($by->id, $others[0]))->first() ?? throw $taken;
        }
    }

    /**
     * Someone's conversation with the Assistant, in a project or outside any: one per person
     * and project, started when first wanted (joining a project starts its own), pinned to
     * begin with
     */
    public function assistantFor(User $user, ?Project $project = null): Conversation
    {
        $mine = fn () => Conversation::where('project_id', $project?->id)->assistantOf($user)->first();

        // A null project repeats under the unique key: two first visits at once take turns
        return $mine() ?? DB::transaction(function () use ($user, $project, $mine) {
            User::whereKey($user->id)->lockForUpdate()->first();
            if ($found = $mine()) {
                return $found;
            }

            $conversation = (new Conversation())->forceFill(['project_id' => $project?->id, 'is_assistant' => true, 'pair' => Conversation::assistantPairOf($user)]);
            $conversation->save();
            $conversation->participants()->attach($user->id, ['pinned_at' => now()]);

            return $conversation;
        });
    }

    /**
     * Their conversation with the Assistant, for whoever joining gave none: anyone outside a
     * project, a support account in one (where the project has the Assistant)
     */
    public function assistantWithoutMembership(User $user, ?Project $project): ?Conversation
    {
        if ($project && ($user->membershipIn($project) || ! $project->hasFeature(ProjectFeature::ASSISTANT))) {
            return null;
        }

        return $this->assistantFor($user, $project);
    }

    /** Someone's first arrival, which the Assistant opens its conversation to greet (where it answers at all) */
    public static function welcomes(User $user): bool
    {
        return ! $user->welcomed_at && config('assistant.driver') !== 'off';
    }

    /**
     * A group's name (with none given, it stays as it is), and more people in it. All of it
     * or, someone being refused, none.
     *
     * @param array{title?: ?string, people?: list<int>} $changes
     */
    public function update(Conversation $conversation, array $changes): void
    {
        $added = [];
        if ($changes['people'] ?? []) {
            $added = array_values(array_diff(
                $this->ofProject($conversation->project, $changes['people']),
                $conversation->participants()->pluck('users.id')->all(),
            ));
            $this->ensureRoomForAGroup($conversation->project, $added);
        }

        DB::transaction(function () use ($conversation, $changes, $added) {
            if (array_key_exists('title', $changes)) {
                $conversation->update(['title' => $changes['title'] ?: null]);
            }
            $conversation->participants()->syncWithoutDetaching($added);
        });
    }

    /** Pinned, it stays at the top of that person's list */
    public function pin(Conversation $conversation, User $user, bool $pinned): void
    {
        $conversation->participants()->updateExistingPivot($user->id, ['pinned_at' => $pinned ? now() : null]);
    }

    /** Leaving a group; whoever remains may bring others in, the last to leave takes it along */
    public function leave(Conversation $conversation, User $user): void
    {
        $conversation->participants()->detach($user->id);
        if (! $conversation->participants()->exists()) {
            $conversation->delete();
        }
    }

    /**
     * Nobody ends up in more groups than there can be: someone starting one is told to leave
     * another, and someone at the limit cannot be brought in
     *
     * @param list<int> $people
     *
     * @throws ValidationException
     */
    private function ensureRoomForAGroup(Project $project, array $people, ?User $starting = null): void
    {
        $max = config('limits.chat_groups_per_person');
        $full = User::whereIn('id', $people)
            ->whereHas('conversations', fn ($q) => $q->where('project_id', $project->id)->where('is_group', true)->where('is_community', false), '>=', $max)
            ->get();

        if ($starting && $full->contains($starting)) {
            throw ValidationException::withMessages(['people' => __('validation.chat_group_limit', ['max' => $max])]);
        }
        if ($full->isNotEmpty()) {
            throw ValidationException::withMessages(['people' => __('validation.chat_group_limit_other', ['name' => $full->first()->name, 'max' => $max])]);
        }
    }

    /**
     * @param array<int> $people
     *
     * @return list<int>
     */
    private function ofProject(Project $project, array $people): array
    {
        $people = array_values(array_unique(array_map('intval', $people)));
        $found = $project->members()->whereIn('users.id', $people)->pluck('users.id')->all();

        if (! $people || count($found) !== count($people)) {
            throw ValidationException::withMessages(['people' => __('validation.chat_people')]);
        }

        return $found;
    }
}
