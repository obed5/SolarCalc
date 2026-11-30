<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Policies;

use App\Domains\Quotations\Models\Quotation;
use App\Models\User;

class QuotationPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('quotations.view');
    }

    public function view(User $user, Quotation $quotation): bool
    {
        return $user->can('quotations.view') && $user->belongsToOrganization($quotation->organization_id);
    }

    public function create(User $user): bool
    {
        return $user->can('quotations.manage');
    }

    public function update(User $user, Quotation $quotation): bool
    {
        return $user->can('quotations.manage') && $user->belongsToOrganization($quotation->organization_id);
    }

    public function delete(User $user, Quotation $quotation): bool
    {
        return $user->can('quotations.manage') && $user->belongsToOrganization($quotation->organization_id);
    }
}
