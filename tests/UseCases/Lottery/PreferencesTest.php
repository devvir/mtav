<?php

use Illuminate\Support\Facades\DB;

/**
 * Each family ranks the units of its own type, from most to least wanted. Any member
 * of the family can change the ranking until the lottery starts. Families see only
 * their own ranking.
 */

beforeEach(function () {
    $this->project = aProject();
    $this->type = aUnitType($this->project);
    $this->units = collect(range(1, 3))->map(fn () => aUnit($this->type));

    $this->family = aFamily($this->project, $this->type);
    $this->member = aMemberOf($this->family);
});

function rankingSeenBy($test, $member): array
{
    return collect($test->as($member, $test->project)->get(route('lottery.show'))->inertiaProps('ranking'))
        ->pluck('id')->all();
}

function rank($test, $member, iterable $units)
{
    return $test->as($member, $test->project)->put(route('lottery.preferences'), [
        'preferences' => collect($units)->pluck('id')->values()->all(),
    ]);
}

it('shows a family a ranking of exactly the units of its type', function () {
    aUnit(aUnitType($this->project)); // A unit of another type

    expect(rankingSeenBy($this, $this->member))->toEqualCanonicalizing($this->units->pluck('id')->all());
});

it('names the family and the type of unit it ranks', function () {
    $family = $this->as($this->member, $this->project)->get(route('lottery.show'))->inertiaProps('family');

    expect($family)->id->toBe($this->family->id)->name->toBe($this->family->name)
        ->unit_type->toBe(['id' => $this->type->id, 'name' => $this->type->name]);
});

it('saves a family\'s ranking, shared by all its members', function () {
    $ranking = $this->units->reverse();
    $relative = aMemberOf($this->family);

    rank($this, $this->member, $ranking)->assertSessionHasNoErrors();

    expect(rankingSeenBy($this, $relative))->toBe($ranking->pluck('id')->values()->all());
});

it('keeps unranked units after the ranked ones', function () {
    [$first, $second] = [$this->units[2], $this->units[0]];

    rank($this, $this->member, [$first, $second])->assertSessionHasNoErrors();

    expect(array_slice(rankingSeenBy($this, $this->member), 0, 2))->toBe([$first->id, $second->id]);
});

it('rejects units of another type', function () {
    $foreignUnit = aUnit(aUnitType($this->project));

    rank($this, $this->member, [...$this->units, $foreignUnit])->assertSessionHasErrors();
});

it('notes who left the ranking as what, a sitting of changes as one', function () {
    [$a, $b, $c] = $this->units->all();
    $noted = fn () => App\Models\Activity::where('action', 'ranked')->where('subject_id', $this->family->id)->orderBy('id')->get();

    rank($this, $this->member, [$a, $b, $c]);
    rank($this, $this->member, [$b, $a, $c]);
    rank($this, $this->member, [$b, $a, $c]);

    expect($noted())->toHaveCount(1)
        ->and($noted()->first()->changes['ranking'])->toBe([[], [$b->id, $a->id, $c->id]])
        ->and($noted()->first()->actor)->toBe($this->member->name);

    $this->travel(31)->minutes();
    rank($this, $this->member, [$c, $b, $a]);

    expect($noted())->toHaveCount(2)
        ->and($noted()->last()->changes['ranking'])->toBe([[$b->id, $a->id, $c->id], [$c->id, $b->id, $a->id]]);
});

it('never shows a family the ranking of another family', function () {
    $neighbour = aMemberOf(aFamily($this->project, $this->type));
    [$a, $b, $c] = $this->units->all();

    rank($this, $this->member, [$a, $b, $c]);
    rank($this, $neighbour, [$c, $b, $a]);

    expect(rankingSeenBy($this, $this->member))->toBe([$a->id, $b->id, $c->id])
        ->and(rankingSeenBy($this, $neighbour))->toBe([$c->id, $b->id, $a->id]);
});

it('adds a new unit of the family\'s type to its ranking', function () {
    rankingSeenBy($this, $this->member);
    $newUnit = aUnit($this->type);

    expect(rankingSeenBy($this, $this->member))->toContain($newUnit->id)->toHaveCount(4);
});

it('follows the family when it moves to another unit type', function () {
    $newType = aUnitType($this->project);
    $newUnits = collect(range(1, 2))->map(fn () => aUnit($newType));
    rank($this, $this->member, $this->units);

    $this->family->update(['unit_type_id' => $newType->id]);

    expect(rankingSeenBy($this, $this->member))->toEqualCanonicalizing($newUnits->pluck('id')->all());
});

it('cannot be changed once the lottery has started', function () {
    $before = rankingSeenBy($this, $this->member);
    aLotteryInProgress($this->project);

    rank($this, $this->member, $this->units->reverse())->assertSessionHas('error');

    expect(rankingSeenBy($this, $this->member))->toBe($before);
});

describe('A ranking sent', function () {
    function ranksRaw($test, $member, mixed $preferences)
    {
        return $test->as($member, $test->project)->put(route('lottery.preferences'), ['preferences' => $preferences]);
    }

    it('is refused past 1000 units, without reading them', function () {
        DB::enableQueryLog();

        ranksRaw($this, $this->member, range(1, 1001))->assertSessionHasErrors('preferences');

        expect(collect(DB::getQueryLog())->pluck('query')->filter(fn ($query) => str_contains($query, 'from `units`') && str_contains($query, ' in (')))->toBeEmpty()
            ->and($this->family->preferences()->count())->toBe(0);
    });

    it('takes every unit of a type up to that size', function () {
        ranksRaw($this, $this->member, $this->units->pluck('id')->all())->assertSessionHasNoErrors();

        expect($this->family->preferences()->count())->toBe(3);
    });

    it('may be empty, which clears it', function () {
        rank($this, $this->member, $this->units);

        ranksRaw($this, $this->member, [])->assertSessionHasNoErrors();

        expect($this->family->preferences()->count())->toBe(0);
    });

    it('takes only whole numbers', function () {
        ranksRaw($this, $this->member, ['a'])->assertSessionHasErrors('preferences.0');
        ranksRaw($this, $this->member, 'a')->assertSessionHasErrors('preferences');
    });

    it('is limited to 120 a minute for each person', function () {
        foreach (range(1, 120) as $_) {
            rank($this, $this->member, $this->units)->assertSessionMissing('error');
        }

        rank($this, $this->member, $this->units)->assertSessionHas('error', __('flash.too_many_attempts'));
    });
});
