<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Policies;

use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Models\User;

class EquipmentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('catalog.view');
    }

    public function view(User $user, EquipmentItem $item): bool
    {
        if (! $user->can('catalog.view')) {
            return false;
        }

        return $item->organization_id === null || $user->belongsToOrganization($item->organization_id);
    }

    public function create(User $user): bool
    {
        return $user->can('catalog.manage');
    }

    public function update(User $user, EquipmentItem $item): bool
    {
        if (! $user->can('catalog.manage')) {
            return false;
        }

        // Catalogue commun (fournisseurs importés) : tenu par les administrateurs de l'entreprise.
        if ($item->organization_id === null) {
            return $user->isSuperAdmin() || $user->hasRole(RolePermissions::ROLE_ADMIN);
        }

        return $user->belongsToOrganization($item->organization_id);
    }

    public function delete(User $user, EquipmentItem $item): bool
    {
        return $this->update($user, $item);
    }
}
