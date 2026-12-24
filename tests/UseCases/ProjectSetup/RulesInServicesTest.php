<?php

use App\Models\Unit;
use App\Services\AccountService;
use App\Services\FamilyService;
use App\Services\InvitationLimits;
use App\Services\MembershipService;
use App\Services\UnitService;
use Illuminate\Validation\ValidationException;

/**
 * The rules hold for whatever calls the services, not only for the pages: an import, a command
 * or the Assistant meets the same refusals.
 */

beforeEach(function () {
    $this->project = aProject();
    $this->type = aUnitType($this->project);
    $this->family = aFamily($this->project, $this->type);
});

function refusedWith(Closure $change, string $field): void
{
    expect($change)->toThrow(fn (ValidationException $refused) => expect($refused->errors())->toHaveKey($field));
}

describe('Families', function () {
    it('registers a family with someone invited to it', function () {
        $family = app(FamilyService::class)->register($this->project, ['name' => 'Silva', 'unit_type_id' => $this->type->id], ['email' => 'silva@example.com'], anAdminOf($this->project));

        expect($family->invitations()->pending()->value('email'))->toBe('silva@example.com');
    });

    it('keeps a family with people in it, or a unit', function () {
        aMemberOf($this->family);
        refusedWith(fn () => app(FamilyService::class)->archive($this->family), 'family');

        $empty = aFamily($this->project, $this->type);
        aUnit($this->type, ['family_id' => $empty->id]);
        refusedWith(fn () => app(FamilyService::class)->archive($empty), 'family');

        expect($this->family->fresh()->trashed())->toBeFalse()->and($empty->fresh()->trashed())->toBeFalse();
    });

    it('keeps a family\'s unit type while a run is being solved', function () {
        aLotteryInProgress($this->project);

        refusedWith(fn () => app(FamilyService::class)->change($this->family, ['name' => 'X', 'unit_type_id' => aUnitType($this->project)->id]), 'unit_type_id');
    });
});

describe('Units', function () {
    it('adds a unit on the plan, of a type made on the way', function () {
        $item = app(UnitService::class)->add($this->project, ['identifier' => 'A-1', 'new_unit_type' => ['name' => 'Loft']], anAdminOf($this->project));

        expect($item->unit->identifier)->toBe('A-1')->and($item->unit->type->name)->toBe('Loft');
    });

    it('keeps a unit a family received, and a type in use', function () {
        $unit = aUnit($this->type, ['family_id' => $this->family->id]);

        refusedWith(fn () => app(UnitService::class)->remove($unit), 'unit');
        refusedWith(fn () => app(UnitService::class)->removeType($this->type), 'unit_type');
        expect(Unit::find($unit->id))->not->toBeNull();
    });
});

describe('People and accounts', function () {
    it('keeps a project\'s last admin from leaving it', function () {
        $admin = anAdminOf($this->project);

        refusedWith(fn () => app(MembershipService::class)->leave($this->project, $admin), 'membership');
    });

    it('takes the superadmin role from nobody\'s own account, nor from the owner\'s', function () {
        $superadmin = aSuperadmin();
        $owner = aSuperadmin();
        $owner->forceFill(['is_owner' => true])->save();

        refusedWith(fn () => app(AccountService::class)->revokeSuperadmin($superadmin, $superadmin), 'grant');
        refusedWith(fn () => app(AccountService::class)->revokeSuperadmin($owner, $superadmin), 'grant');
    });

    it('counts invitations to an address, and stops them at the hour\'s limit', function () {
        $limits = app(InvitationLimits::class);
        foreach (range(1, config('limits.invitations_per_address_per_hour')) as $sent) {
            $limits->ensureWithin($this->project, 'often@example.com');
            $limits->count($this->project, 'often@example.com');
        }

        refusedWith(fn () => $limits->ensureWithin($this->project, 'often@example.com'), 'email');
    });
});
