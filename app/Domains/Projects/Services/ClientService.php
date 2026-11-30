<?php

declare(strict_types=1);

namespace App\Domains\Projects\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Projects\Models\Client;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class ClientService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /** @param array<string, mixed> $data */
    public function create(array $data, User $actor): Client
    {
        return DB::transaction(function () use ($data, $actor): Client {
            $client = Client::create([
                ...$data,
                'organization_id' => $actor->organization_id,
                'created_by' => $actor->id,
                'is_demo' => false,
            ]);

            $this->activityLogger->log(
                action: 'client.created',
                description: "Client créé : {$client->name}",
                subject: $client,
                actor: $actor,
            );

            return $client;
        });
    }

    /** @param array<string, mixed> $data */
    public function update(Client $client, array $data, User $actor): Client
    {
        return DB::transaction(function () use ($client, $data, $actor): Client {
            $client->update($data);

            $this->activityLogger->log(
                action: 'client.updated',
                description: "Client mis à jour : {$client->name}",
                subject: $client,
                actor: $actor,
            );

            return $client->refresh();
        });
    }

    public function delete(Client $client, User $actor): void
    {
        DB::transaction(function () use ($client, $actor): void {
            $name = $client->name;
            $client->delete();

            $this->activityLogger->log(
                action: 'client.deleted',
                description: "Client archivé : {$name}",
                subject: $client,
                actor: $actor,
            );
        });
    }
}
