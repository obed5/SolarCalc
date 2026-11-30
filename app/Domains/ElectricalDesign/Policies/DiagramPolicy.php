<?php

declare(strict_types=1);

namespace App\Domains\ElectricalDesign\Policies;

use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Models\User;

class DiagramPolicy
{
    public function view(User $user, Diagram $diagram): bool
    {
        return $user->can('diagrams.view')
            && $user->belongsToOrganization($diagram->organization_id);
    }

    public function create(User $user, Building $building): bool
    {
        return $user->can('diagrams.edit')
            && $user->belongsToOrganization($building->project?->organization_id);
    }

    public function update(User $user, Diagram $diagram): bool
    {
        return $user->can('diagrams.edit')
            && $user->belongsToOrganization($diagram->organization_id);
    }

    public function delete(User $user, Diagram $diagram): bool
    {
        return $user->can('diagrams.edit')
            && $user->belongsToOrganization($diagram->organization_id);
    }
}
