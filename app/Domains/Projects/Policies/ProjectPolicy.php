<?php

declare(strict_types=1);

namespace App\Domains\Projects\Policies;

use App\Domains\Projects\Models\Project;
use App\Models\User;

class ProjectPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('projects.view');
    }

    public function view(User $user, Project $project): bool
    {
        if (! $user->can('projects.view') || ! $user->belongsToOrganization($project->organization_id)) {
            return false;
        }

        if (($project->visibility ?? 'organization') === 'organization' || $user->isSuperAdmin() || $user->hasRole('admin')) {
            return true;
        }

        return $project->created_by === $user->id
            || $project->assigned_engineer_id === $user->id
            || $project->members()->where('users.id', $user->id)->exists();
    }

    public function create(User $user): bool
    {
        return $user->can('projects.create');
    }

    public function update(User $user, Project $project): bool
    {
        return $user->can('projects.update') && $this->view($user, $project);
    }

    public function delete(User $user, Project $project): bool
    {
        return $user->can('projects.delete') && $this->view($user, $project);
    }
}
