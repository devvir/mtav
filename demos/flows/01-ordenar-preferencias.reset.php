<?php

// María's family (Las Acacias) back to the order the demo seeds, A-005 last
$family = App\Models\User::where('email', 'member@example.com')->first()
    ->membershipIn(App\Models\Project::where('name', 'Cooperativa Las Acacias')->first())->family;
$order = ['A-006', 'A-106', 'A-004', 'A-003', 'A-103', 'A-104', 'A-105', 'A-204', 'A-205', 'A-206', 'A-203', 'A-005'];
$ids = App\Models\Unit::where('unit_type_id', $family->unit_type_id)->whereIn('identifier', $order)->pluck('id', 'identifier');
app(App\Services\Lottery\PreferencesService::class)->rank($family, array_map(fn ($identifier) => $ids[$identifier], $order));
