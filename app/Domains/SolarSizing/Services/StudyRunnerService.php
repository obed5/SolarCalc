<?php

declare(strict_types=1);

namespace App\Domains\SolarSizing\Services;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Buildings\Models\Building;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Engine\Standards\StandardsLibrary;
use App\Engine\Support\EngineResult;
use App\Engine\Support\NormProfileData;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class StudyRunnerService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    public function resolveNormProfileData(Building $building): NormProfileData
    {
        /** @var NormProfile|null $profile */
        $profile = $building->project?->normProfile
            ?? NormProfile::where('is_system', true)->first();

        return $this->toNormProfileData($profile);
    }

    public function toNormProfileData(?NormProfile $profile): NormProfileData
    {
        if (! $profile) {
            return new NormProfileData;
        }

        $rules = $profile->rules_json ?? [];

        return new NormProfileData(
            code: $profile->code,
            name: $profile->name,
            standardReference: $profile->standard_reference,
            nominalVoltageMonoV: (float) $profile->nominal_voltage_mono_v,
            nominalVoltageTriV: (float) $profile->nominal_voltage_tri_v,
            frequencyHz: (int) $profile->frequency_hz,
            maxVdropDcPct: (float) $profile->max_vdrop_dc_pct,
            maxVdropAcLightingPct: (float) $profile->max_vdrop_ac_lighting_pct,
            maxVdropAcOtherPct: (float) $profile->max_vdrop_ac_other_pct,
            defaultAmbientTempC: (float) $profile->default_ambient_temp_c,
            defaultMinTempC: (float) $profile->default_min_temp_c,
            defaultMaxTempC: (float) $profile->default_max_temp_c,
            earthTouchVoltageLimitV: (float) $profile->earth_touch_voltage_limit_v,
            pvStringFuseMinParallel: (int) ($rules['pv_string_fuse_min_parallel'] ?? 3),
            pvIscSafetyFactor: (float) ($rules['pv_isc_safety_factor'] ?? 1.25),
            phaseImbalanceWarnPct: (float) ($rules['phase_imbalance_warn_pct'] ?? 15.0),
            dcAcRatioMin: (float) ($rules['dc_ac_ratio_min'] ?? 0.80),
            dcAcRatioMax: (float) ($rules['dc_ac_ratio_max'] ?? 1.35),
            editionVersion: (string) ($profile->edition_version ?: '2024'),
            applicabilityScope: (string) ($profile->applicability_scope ?: 'Installations BT ≤ 1 000 V AC / ≤ 1 500 V DC et systèmes PV IEC 62548.'),
            limitsNotes: (string) ($profile->limits_notes ?: 'Ne remplace pas une étude HTA, ATEX, sélectivité dynamique constructeur ni une mesure terrain.'),
        );
    }

    /**
     * Persists an immutable versioned CalculationRun inside a DB transaction.
     *
     * @param  array<string, int|null>  $parentRunIds
     */
    public function persistRun(
        Building $building,
        EngineResult $result,
        User $actor,
        ?NormProfileData $normData = null,
        array $parentRunIds = [],
    ): CalculationRun {
        $standards = StandardsLibrary::forModule($result->moduleType, $normData?->code);
        if ($standards === [] && ! isset(StandardsLibrary::NON_NORMATIVE[$result->moduleType])) {
            throw new \LogicException("Aucune norme déclarée pour le calcul « {$result->moduleType} » (StandardsLibrary).");
        }

        return DB::transaction(function () use ($building, $result, $actor, $normData, $parentRunIds, $standards): CalculationRun {
            $project = $building->project;

            $latestVersion = (int) CalculationRun::where('building_id', $building->id)
                ->where('module_type', $result->moduleType)
                ->lockForUpdate()
                ->max('version_number');

            CalculationRun::where('building_id', $building->id)
                ->where('module_type', $result->moduleType)
                ->where('is_current', true)
                ->update(['is_current' => false]);

            $run = CalculationRun::create([
                'organization_id' => $project->organization_id,
                'project_id' => $project->id,
                'building_id' => $building->id,
                'module_type' => $result->moduleType,
                'version_number' => $latestVersion + 1,
                'is_current' => true,
                'engine_version' => $result->engineVersion,
                'norm_profile_id' => $project->norm_profile_id,
                'norm_profile_snapshot_json' => [...($normData?->toArray() ?? []), 'standards' => $standards],
                'status' => $result->status,
                'inputs_json' => $result->inputs,
                'units_json' => $result->units,
                'formulas_json' => $result->formulas,
                'assumptions_json' => $result->assumptions,
                'missing_data_json' => $result->missingData,
                'warnings_json' => $result->warnings,
                'errors_json' => $result->errors,
                'outputs_json' => $result->outputs,
                'summary_metrics_json' => $result->summaryMetrics,
                'parent_run_ids_json' => $parentRunIds ?: null,
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->activityLogger->log(
                action: "calculation.{$result->moduleType}",
                description: "Calcul {$result->moduleType} v{$run->version_number} ({$run->status}) sur {$building->code}",
                subject: $run,
                actor: $actor,
                properties: ['engine_version' => $result->engineVersion, 'status' => $result->status],
                organizationId: $project->organization_id,
            );

            return $run;
        });
    }

    public function latestRun(Building $building, string $moduleType): ?CalculationRun
    {
        return CalculationRun::where('building_id', $building->id)
            ->where('module_type', $moduleType)
            ->where('is_current', true)
            ->first();
    }
}
