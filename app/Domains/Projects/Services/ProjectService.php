<?php

declare(strict_types=1);

namespace App\Domains\Projects\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Models\ProjectVariant;
use App\Domains\SolarSizing\Models\CalculationRun;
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
            $orgId = (int) ($actor->organization_id ?? 0);
            $reference = $data['reference'] ?? $this->generateReference($orgId);

            $project = Project::create([
                ...$data,
                'organization_id' => $orgId,
                'reference' => $reference,
                'visibility' => $data['visibility'] ?? 'organization',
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

    public function duplicate(Project $source, User $actor): Project
    {
        return DB::transaction(function () use ($source, $actor): Project {
            $source->load(['buildings.appliances', 'buildings.electricalCircuits']);
            $reference = $this->generateReference((int) $source->organization_id);

            $copy = Project::create([
                'organization_id' => $source->organization_id,
                'client_id' => $source->client_id,
                'norm_profile_id' => $source->norm_profile_id,
                'reference' => $reference,
                'name' => $source->name.' (Copie)',
                'description' => $source->description,
                'status' => 'draft',
                'activity' => $source->activity,
                'visibility' => $source->visibility ?? 'organization',
                'country' => $source->country,
                'city' => $source->city,
                'address' => $source->address,
                'latitude' => $source->latitude,
                'longitude' => $source->longitude,
                'altitude_m' => $source->altitude_m,
                'site_hsp_annual' => $source->site_hsp_annual,
                'site_hsp_monthly_json' => $source->site_hsp_monthly_json,
                'site_temp_min_c' => $source->site_temp_min_c,
                'site_temp_max_c' => $source->site_temp_max_c,
                'solar_data_source' => $source->solar_data_source,
                'is_demo' => false,
                'duplicated_from_project_id' => $source->id,
                'assigned_engineer_id' => $actor->id,
                'created_by' => $actor->id,
            ]);

            foreach ($source->buildings as $bld) {
                $newBld = $copy->buildings()->create([
                    'code' => $bld->code,
                    'name' => $bld->name,
                    'usage_type' => $bld->usage_type,
                    'system_type' => $bld->system_type,
                    'phase_type' => $bld->phase_type,
                    'nominal_voltage_v' => $bld->nominal_voltage_v,
                    'frequency_hz' => $bld->frequency_hz,
                    'earthing_system' => $bld->earthing_system,
                    'roof_area_m2' => $bld->roof_area_m2,
                    'roof_azimuth_deg' => $bld->roof_azimuth_deg,
                    'roof_tilt_deg' => $bld->roof_tilt_deg,
                    'shading_loss_pct' => $bld->shading_loss_pct,
                    'notes' => $bld->notes,
                ]);

                foreach ($bld->appliances as $app) {
                    $newBld->appliances()->create($app->only([
                        'source_module', 'name', 'category', 'load_type', 'rated_power_w', 'voltage_v', 'nominal_current_a',
                        'power_factor', 'startup_factor', 'quantity', 'daily_hours', 'usage_days_per_week',
                        'utilization_factor', 'simultaneity_factor', 'priority', 'hourly_profile_json', 'notes',
                    ]));
                }

                foreach ($bld->electricalCircuits as $circ) {
                    $newBld->electricalCircuits()->create($circ->only([
                        'code', 'name', 'circuit_type', 'phase_assignment', 'voltage_v', 'power_w',
                        'power_factor', 'length_m', 'conductor_material', 'insulation_type',
                        'installation_method', 'ambient_temp_c', 'grouping_circuits_count',
                    ]));
                }
            }

            $this->activityLogger->log(
                action: 'project.duplicated',
                description: "Projet dupliqué : {$source->reference} → {$copy->reference}",
                subject: $copy,
                actor: $actor,
                organizationId: $copy->organization_id,
            );

            return $copy;
        });
    }

    public function archive(Project $project, User $actor): Project
    {
        return DB::transaction(function () use ($project, $actor): Project {
            $project->update([
                'status' => 'archived',
                'archived_at' => now(),
                'archived_by' => $actor->id,
            ]);

            $this->activityLogger->log(
                action: 'project.archived',
                description: "Projet archivé : {$project->reference}",
                subject: $project,
                actor: $actor,
                organizationId: $project->organization_id,
            );

            return $project->refresh();
        });
    }

    public function restore(Project $project, User $actor): Project
    {
        return DB::transaction(function () use ($project, $actor): Project {
            $project->update([
                'status' => 'in_study',
                'archived_at' => null,
                'archived_by' => null,
            ]);

            $this->activityLogger->log(
                action: 'project.restored',
                description: "Projet restauré depuis les archives : {$project->reference}",
                subject: $project,
                actor: $actor,
                organizationId: $project->organization_id,
            );

            return $project->refresh();
        });
    }

    /** @param array<string, mixed> $data */
    public function createVariantSnapshot(Project $project, ?Building $building, array $data, User $actor): ProjectVariant
    {
        return DB::transaction(function () use ($project, $building, $data, $actor): ProjectVariant {
            $targetBuilding = $building ?? $project->buildings()->orderBy('code')->first();

            $runs = $targetBuilding
                ? CalculationRun::where('building_id', $targetBuilding->id)->where('is_current', true)->get()->keyBy('module_type')
                : collect();

            $sourceRunIds = [];
            foreach ($runs as $mod => $run) {
                $sourceRunIds[$mod] = $run->id;
            }

            $metrics = [
                'building_code' => $targetBuilding?->code,
                'daily_energy_kwh' => $runs->get('energy_balance')?->outputs_json['daily_energy_kwh'] ?? null,
                'peak_power_w' => $runs->get('energy_balance')?->outputs_json['peak_startup_power_w'] ?? null,
                'installed_pv_kwp' => $runs->get('pv_sizing')?->outputs_json['installed_pv_kwp'] ?? null,
                'panel_count' => $runs->get('pv_sizing')?->outputs_json['panel_count'] ?? null,
                'battery_energy_kwh' => $runs->get('battery_sizing')?->outputs_json['installed_energy_kwh'] ?? null,
                'battery_autonomy_days' => $runs->get('battery_sizing')?->outputs_json['actual_autonomy_days'] ?? null,
                'controller_type' => $runs->get('charge_controller')?->outputs_json['controller_type'] ?? null,
                'controller_current_a' => $runs->get('charge_controller')?->outputs_json['required_charge_current_a'] ?? null,
                'is_compatible' => $runs->get('compatibility')?->outputs_json['is_compatible'] ?? null,
                'autonomy_rate_pct' => $runs->get('hourly_simulation')?->outputs_json['autonomy_rate_pct'] ?? null,
                'ens_kwh' => $runs->get('hourly_simulation')?->outputs_json['ens_kwh'] ?? null,
                'non_compliant_circuits' => $runs->get('electrical_calc')?->outputs_json['non_compliant_circuits_count'] ?? null,
            ];

            $nextIndex = ProjectVariant::where('project_id', $project->id)->count() + 1;
            $code = strtoupper((string) ($data['code'] ?? sprintf('VAR-%02d', $nextIndex)));

            $variant = ProjectVariant::create([
                'organization_id' => $project->organization_id,
                'project_id' => $project->id,
                'building_id' => $targetBuilding?->id,
                'code' => $code,
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'is_baseline' => (bool) ($data['is_baseline'] ?? ($nextIndex === 1)),
                'parameters_json' => [
                    'hsp_annual' => $project->site_hsp_annual,
                    'system_type' => $targetBuilding?->system_type,
                    'phase_type' => $targetBuilding?->phase_type,
                ],
                'snapshot_metrics_json' => $metrics,
                'source_run_ids_json' => $sourceRunIds,
                'created_by' => $actor->id,
            ]);

            $this->activityLogger->log(
                action: 'project.variant.created',
                description: "Variante {$variant->code} ({$variant->name}) enregistrée sur {$project->reference}",
                subject: $variant,
                actor: $actor,
                organizationId: $project->organization_id,
            );

            return $variant;
        });
    }

    public function delete(Project $project, User $actor): void
    {
        DB::transaction(function () use ($project, $actor): void {
            $ref = $project->reference;
            $project->delete();

            $this->activityLogger->log(
                action: 'project.deleted',
                description: "Projet supprimé : {$ref}",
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
