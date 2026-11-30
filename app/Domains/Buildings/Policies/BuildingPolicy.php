<?php

declare(strict_types=1);

namespace App\Domains\Buildings\Policies;

use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Models\User;

class BuildingPolicy
{
    public function view(User $user, Building $building): bool
    {
        return $user->can('buildings.view')
            && $user->belongsToOrganization($building->project?->organization_id);
    }

    public function create(User $user, Project $project): bool
    {
        return $user->can('buildings.create')
            && $user->belongsToOrganization($project->organization_id);
    }

    public function update(User $user, Building $building): bool
    {
        return $user->can('buildings.update')
            && $user->belongsToOrganization($building->project?->organization_id);
    }

    public function delete(User $user, Building $building): bool
    {
        return $user->can('buildings.delete')
            && $user->belongsToOrganization($building->project?->organization_id);
    }
}
