<?php

namespace App\Http\Resources;

use App\Models\Family;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A family, with what of it was loaded: its people as the viewer may see them, or by name
 * alone (namesOnly) for someone who may not belong in the project yet.
 *
 * @mixin Family
 */
class FamilyResource extends JsonResource
{
    private bool $namesOnly = false;

    public function namesOnly(): static
    {
        $this->namesOnly = true;

        return $this;
    }

    public function toArray(Request $request): array
    {
        return [
            'id'        => $this->id,
            'name'      => $this->name,
            'avatar'    => $this->resource->avatar_url,
            'unit_type' => $this->whenLoaded('unitType', fn () => ['id' => $this->unitType->id, 'name' => $this->unitType->name]),
            'unit'      => $this->whenLoaded('unit', fn () => $this->unit ? ['id' => $this->unit->id, 'identifier' => $this->unit->identifier] : null),
            'members'   => $this->namesOnly
                ? $this->whenLoaded('members', fn () => $this->members->map(fn (User $person) => ['id' => $person->id, 'name' => $person->name]))
                : MemberResource::collection($this->whenLoaded('members')),
            'members_count' => $this->whenCounted('members'),
            'can'           => [
                'update' => $request->user()?->can('update', $this->resource),
                'delete' => $request->user()?->can('delete', $this->resource),
            ],
        ];
    }
}
