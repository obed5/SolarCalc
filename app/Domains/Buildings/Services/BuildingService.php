<?php

declare(strict_types=1);

namespace App\Domains\Buildings\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class BuildingService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /** @param array<string, mixed> $data */
    public function create(Project $project, array $data, User $actor): Building
    {
        return DB::transaction(function () use ($project, $data, $actor): Building {
            $code = $data['code'] ?? $this->generateCode($project);

            $building = $project->buildings()->create([
                ...$data,
                'code' => strtoupper($code),
            ]);

            $this->activityLogger->log(
                action: 'building.created',
                description: "Bâtiment créé : {$building->code} ({$building->name}) dans {$project->reference}",
                subject: $building,
                actor: $actor,
                organizationId: $project->organization_id,
            );

            return $building;
        });
    }

    /** @param array<string, mixed> $data */
    public function update(Building $building, array $data, User $actor): Building
    {
        return DB::transaction(function () use ($building, $data, $actor): Building {
            if (isset($data['code'])) {
                $data['code'] = strtoupper((string) $data['code']);
            }
            $building->update($data);

            $this->activityLogger->log(
                action: 'building.updated',
                description: "Bâtiment mis à jour : {$building->code} ({$building->name})",
                subject: $building,
                actor: $actor,
                organizationId: $building->project?->organization_id,
            );

            return $building->refresh();
        });
    }

    public function delete(Building $building, User $actor): void
    {
        DB::transaction(function () use ($building, $actor): void {
            $label = "{$building->code} ({$building->name})";
            $orgId = $building->project?->organization_id;
            $building->delete();

            $this->activityLogger->log(
                action: 'building.deleted',
                description: "Bâtiment archivé : {$label}",
                subject: $building,
                actor: $actor,
                organizationId: $orgId,
            );
        });
    }

    private function generateCode(Project $project): string
    {
        $n = $project->buildings()->withTrashed()->count() + 1;

        do {
            $code = sprintf('BAT-%02d', $n);
            $exists = $project->buildings()->withTrashed()->where('code', $code)->exists();
            $n++;
        } while ($exists);

        return $code;
    }
}
