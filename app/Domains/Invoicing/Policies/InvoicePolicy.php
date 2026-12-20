<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Policies;

use App\Domains\Invoicing\Models\Invoice;
use App\Models\User;

/**
 * Les factures suivent les droits des devis (quotations.view / quotations.manage),
 * cloisonnées par organisation.
 */
class InvoicePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('quotations.view');
    }

    public function view(User $user, Invoice $invoice): bool
    {
        return $user->can('quotations.view') && $user->belongsToOrganization($invoice->organization_id);
    }

    public function create(User $user): bool
    {
        return $user->can('quotations.manage');
    }

    public function update(User $user, Invoice $invoice): bool
    {
        return $user->can('quotations.manage') && $user->belongsToOrganization($invoice->organization_id);
    }
}
