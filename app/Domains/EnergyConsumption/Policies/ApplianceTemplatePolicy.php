<?php

declare(strict_types=1);

namespace App\Domains\EnergyConsumption\Policies;

use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EnergyConsumption\Models\ApplianceTemplate;
use App\Models\User;

/** Mêmes droits que le catalogue matériel. */
class ApplianceTemplatePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('catalog.view');
    }

    public function create(User $user): bool
    {
        return $user->can('catalog.manage');
    }

    public function update(User $user, ApplianceTemplate $template): bool
    {
        if (! $user->can('catalog.manage')) {
            return false;
        }

        if ($template->organization_id === null) {
            return $user->isSuperAdmin() || $user->hasRole(RolePermissions::ROLE_ADMIN);
        }

        return $user->belongsToOrganization($template->organization_id);
    }

    public function delete(User $user, ApplianceTemplate $template): bool
    {
        return $this->update($user, $template);
    }
}
