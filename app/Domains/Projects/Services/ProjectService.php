<?php

declare(strict_types=1);

namespace App\Domains\Projects\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class ProjectService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /** @param array<string, mixed> $data */
    public function create(array $data, User $actor): Project
    {
        return DB::transaction(function () use ($data, $actor): Project {
            $orgId = (int) $actor->organization_id;
            $reference = $data['reference'] ?? $this->generateReference($orgId);

            $project = Project::create([
                ...$data,
                'organization_id' => $orgId,
                'reference' => $reference,
                'assigned_engineer_id' => $data['assigned_engineer_id'] ?? $actor->id,
                'created_by' => $actor->id,
                'is_demo' => false,
            ]);

            $this->activityLogger->log(
                action: 'project.created',
                description: "Projet créé : {$project->reference} — {$project->name}",
                subject: $project,
                actor: $actor,
            );

            return $project;
        });
    }

    /** @param array<string, mixed> $data */
    public function update(Project $project, array $data, User $actor): Project
    {
        return DB::transaction(function () use ($project, $data, $actor): Project {
            $project->update($data);

            $this->activityLogger->log(
                action: 'project.updated',
                description: "Projet mis à jour : {$project->reference} — {$project->name}",
                subject: $project,
                actor: $actor,
            );

            return $project->refresh();
        });
    }

    public function delete(Project $project, User $actor): void
    {
        DB::transaction(function () use ($project, $actor): void {
            $ref = $project->reference;
            $project->delete();

            $this->activityLogger->log(
                action: 'project.deleted',
                description: "Projet archivé : {$ref}",
                subject: $project,
                actor: $actor,
            );
        });
    }

    private function generateReference(int $organizationId): string
    {
        $year = now()->format('Y');
        $count = Project::withTrashed()
            ->where('organization_id', $organizationId)
            ->whereYear('created_at', $year)
            ->count() + 1;

        do {
            $candidate = sprintf('SC-%s-%04d', $year, $count);
            $exists = Project::withTrashed()
                ->where('organization_id', $organizationId)
                ->where('reference', $candidate)
                ->exists();
            $count++;
        } while ($exists);

        return $candidate;
    }
}
