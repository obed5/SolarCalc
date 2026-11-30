<?php

declare(strict_types=1);

namespace App\Domains\Projects\Policies;

use App\Domains\Projects\Models\Client;
use App\Models\User;

class ClientPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('clients.view');
    }

    public function view(User $user, Client $client): bool
    {
        return $user->can('clients.view') && $user->belongsToOrganization($client->organization_id);
    }

    public function create(User $user): bool
    {
        return $user->can('clients.create');
    }

    public function update(User $user, Client $client): bool
    {
        return $user->can('clients.update') && $user->belongsToOrganization($client->organization_id);
    }

    public function delete(User $user, Client $client): bool
    {
        return $user->can('clients.delete') && $user->belongsToOrganization($client->organization_id);
    }
}
