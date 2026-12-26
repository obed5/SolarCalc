<?php

declare(strict_types=1);

namespace App\Domains\SolarSizing\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Support\SiteSolar;
use App\Domains\SolarSizing\Services\FinancialAnalysisService;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Finance\FinancialAnalysisEngine;
use App\Engine\Compatibility\DTO\CompatibilityInput;
use App\Engine\Compatibility\SystemCompatibilityEngine;
use App\Engine\Solar\BatterySizingEngine;
use App\Engine\Solar\ChargeControllerSizingEngine;
use App\Engine\Solar\DTO\BatterySizingInput;
use App\Engine\Solar\DTO\ChargeControllerInput;
use App\Engine\Solar\DTO\PvSizingInput;
use App\Engine\Solar\PvSizingEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SolarStudyController extends Controller
{
    public function __construct(
        private readonly PvSizingEngine $pvEngine,
        private readonly BatterySizingEngine $batteryEngine,
        private readonly ChargeControllerSizingEngine $chargeControllerEngine,
        private readonly SystemCompatibilityEngine $compatibilityEngine,
        private readonly StudyRunnerService $runner,
        private readonly FinancialAnalysisService $financial,
    ) {}

    public function runFinancial(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate(FinancialAnalysisService::validationRules());
        $run = $this->financial->run($building, $data, $request->user());

        return redirect()->route('projects.buildings.solar.show', [$project, $building, 'tab' => 'financial'])
            ->with('success', "Analyse de rentabilité v{$run->version_number} enregistrée ({$run->status}).");
    }

    public function show(Request $request, Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.view'), 403);

        $orgId = $project->organization_id;
        $catalog = EquipmentItem::visibleToOrganization($orgId)
            ->where('is_active', true)
            ->whereIn('category', ['pv_panel', 'battery', 'inverter', 'mppt_controller'])
            ->orderBy('manufacturer')
            ->orderBy('model')
            ->get();

        return Inertia::render('Solar/Show', [
            'project' => $project->load(['client:id,name', 'normProfile']),
            'building' => $building,
            // Le champ PV se dimensionne sur le mois le plus faible quand il est connu.
            'sizingSolar' => SiteSolar::forSizing($project),
            'initialTab' => $request->string('tab')->toString() ?: 'pv',
            'energyRun' => $this->runner->latestRun($building, 'energy_balance'),
            'pvRun' => $this->runner->latestRun($building, 'pv_sizing'),
            'batteryRun' => $this->runner->latestRun($building, 'battery_sizing'),
            'chargeControllerRun' => $this->runner->latestRun($building, 'charge_controller'),
            'compatibilityRun' => $this->runner->latestRun($building, 'compatibility'),
            'financialRun' => $this->runner->latestRun($building, FinancialAnalysisEngine::MODULE_TYPE),
            'financialDefaults' => $this->financial->defaults($building),
            'panels' => $catalog->where('category', 'pv_panel')->values(),
            'batteries' => $catalog->where('category', 'battery')->values(),
            'mpptControllers' => $catalog->where('category', 'mppt_controller')->values(),
            'inverters' => $catalog->where('category', 'inverter')->values(),
        ]);
    }

    public function runPv(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'panel_id' => ['required', 'integer', 'exists:equipment_items,id'],
            'daily_energy_wh' => ['nullable', 'numeric', 'gt:0'],
            'hsp_hours_per_day' => ['nullable', 'numeric', 'between:0.5,10'],
            'solar_data_source' => ['nullable', 'string', 'max:255'],
            'shading_loss_pct' => ['nullable', 'numeric', 'between:0,80'],
            'soiling_loss_pct' => ['nullable', 'numeric', 'between:0,40'],
            'temperature_loss_pct' => ['nullable', 'numeric', 'between:0,40'],
            'mismatch_loss_pct' => ['nullable', 'numeric', 'between:0,20'],
            'dc_cable_loss_pct' => ['nullable', 'numeric', 'between:0,15'],
            'inverter_efficiency_pct' => ['nullable', 'numeric', 'between:70,99.5'],
            'battery_path_efficiency_pct' => ['nullable', 'numeric', 'between:60,100'],
            'coverage_target_pct' => ['nullable', 'numeric', 'between:10,200'],
        ]);

        $panel = EquipmentItem::visibleToOrganization($project->organization_id)
            ->where('category', 'pv_panel')
            ->findOrFail($data['panel_id']);
        $specs = $panel->specs_json ?? [];

        $energyRun = $this->runner->latestRun($building, 'energy_balance');
        $dailyEnergyWh = isset($data['daily_energy_wh'])
            ? (float) $data['daily_energy_wh']
            : ($energyRun?->outputs_json['daily_energy_wh'] ?? null);

        $sizing = SiteSolar::forSizing($project);
        $siteMonthly = SiteSolar::matchesAnnual($project->site_hsp_monthly_json, $project->site_hsp_annual)
            ? $project->site_hsp_monthly_json
            : null;
        $hsp = isset($data['hsp_hours_per_day']) ? (float) $data['hsp_hours_per_day'] : $sizing['hsp'];

        $source = $data['solar_data_source'] ?? $sizing['source'];

        $result = $this->pvEngine->calculate(new PvSizingInput(
            dailyEnergyWh: $dailyEnergyWh !== null ? (float) $dailyEnergyWh : null,
            hspHoursPerDay: $hsp,
            solarDataSource: $source,
            panelPowerWp: isset($specs['power_wp']) ? (float) $specs['power_wp'] : null,
            panelAreaM2: isset($specs['area_m2']) ? (float) $specs['area_m2'] : null,
            panelWeightKg: isset($specs['weight_kg']) ? (float) $specs['weight_kg'] : null,
            roofAreaM2: $building->roof_area_m2 ? (float) $building->roof_area_m2 : null,
            azimuthDeg: (float) ($building->roof_azimuth_deg ?? 0),
            tiltDeg: (float) ($building->roof_tilt_deg ?? 12),
            shadingLossPct: (float) ($data['shading_loss_pct'] ?? $building->shading_loss_pct ?? 0),
            soilingLossPct: (float) ($data['soiling_loss_pct'] ?? 3.0),
            temperatureLossPct: (float) ($data['temperature_loss_pct'] ?? 8.0),
            mismatchLossPct: (float) ($data['mismatch_loss_pct'] ?? 2.0),
            dcCableLossPct: (float) ($data['dc_cable_loss_pct'] ?? 2.0),
            inverterEfficiencyPct: (float) ($data['inverter_efficiency_pct'] ?? 95.0),
            batteryPathEfficiencyPct: (float) ($data['battery_path_efficiency_pct'] ?? ($building->system_type === 'on_grid' ? 100.0 : 92.0)),
            coverageTargetPct: (float) ($data['coverage_target_pct'] ?? 100.0),
            monthlyHsp: SiteSolar::monthlyFor($hsp, $siteMonthly),
        ));

        $normData = $this->runner->resolveNormProfileData($building);
        $run = $this->runner->persistRun(
            $building,
            $result,
            $request->user(),
            $normData,
            ['energy_balance_run_id' => $energyRun?->id, 'panel_equipment_id' => $panel->id]
        );

        return redirect()->route('projects.buildings.solar.show', [$project, $building])
            ->with('success', "Dimensionnement PV v{$run->version_number} enregistré ({$run->status}).");
    }

    public function runBattery(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'battery_id' => ['nullable', 'integer', 'exists:equipment_items,id'],
            'autonomy_days' => ['required', 'numeric', 'gt:0', 'lte:15'],
            'bus_voltage_v' => ['required', 'numeric', 'in:12,24,48,96,192,384,400'],
            'dod_pct' => ['required', 'numeric', 'between:20,95'],
            'round_trip_efficiency_pct' => ['required', 'numeric', 'between:50,100'],
            'autonomy_energy_fraction' => ['nullable', 'numeric', 'between:0.1,1'],
        ]);

        $battery = ! empty($data['battery_id'])
            ? EquipmentItem::visibleToOrganization($project->organization_id)
                ->where('category', 'battery')
                ->findOrFail($data['battery_id'])
            : null;
        $specs = $battery?->specs_json ?? [];

        $energyRun = $this->runner->latestRun($building, 'energy_balance');
        $pvRun = $this->runner->latestRun($building, 'pv_sizing');

        $result = $this->batteryEngine->calculate(new BatterySizingInput(
            dailyEnergyWh: isset($energyRun?->outputs_json['daily_energy_wh']) ? (float) $energyRun->outputs_json['daily_energy_wh'] : null,
            autonomyDays: (float) $data['autonomy_days'],
            busVoltageV: (float) $data['bus_voltage_v'],
            dodPct: (float) $data['dod_pct'],
            roundTripEfficiencyPct: (float) $data['round_trip_efficiency_pct'],
            inverterEfficiencyPct: 94.0,
            autonomyEnergyFraction: (float) ($data['autonomy_energy_fraction'] ?? 1.0),
            unitVoltageV: isset($specs['nominal_voltage_v']) ? (float) $specs['nominal_voltage_v'] : null,
            unitCapacityAh: isset($specs['capacity_ah']) ? (float) $specs['capacity_ah'] : null,
            unitMaxChargeCurrentA: isset($specs['max_charge_current_a']) ? (float) $specs['max_charge_current_a'] : null,
            unitMaxDischargeCurrentA: isset($specs['max_discharge_current_a']) ? (float) $specs['max_discharge_current_a'] : null,
            maxLoadPowerW: isset($energyRun?->outputs_json['active_demand_power_w']) ? (float) $energyRun->outputs_json['active_demand_power_w'] : null,
            installedPvPowerWp: isset($pvRun?->outputs_json['installed_pv_wp']) ? (float) $pvRun->outputs_json['installed_pv_wp'] : null,
            chemistry: $specs['chemistry'] ?? null,
        ));

        $normData = $this->runner->resolveNormProfileData($building);
        $run = $this->runner->persistRun(
            $building,
            $result,
            $request->user(),
            $normData,
            [
                'energy_balance_run_id' => $energyRun?->id,
                'pv_sizing_run_id' => $pvRun?->id,
                'battery_equipment_id' => $battery?->id,
            ]
        );

        return redirect()->route('projects.buildings.solar.show', [$project, $building])
            ->with('success', "Dimensionnement batteries v{$run->version_number} enregistré ({$run->status}).");
    }

    public function runCompatibility(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'panel_id' => ['required', 'integer', 'exists:equipment_items,id'],
            'inverter_id' => ['required', 'integer', 'exists:equipment_items,id'],
            'panels_per_string' => ['required', 'integer', 'min:1', 'max:50'],
            'strings_per_mppt' => ['required', 'integer', 'min:1', 'max:20'],
            'used_mppt_count' => ['required', 'integer', 'min:1', 'max:20'],
        ]);

        $orgId = $project->organization_id;
        $panel = EquipmentItem::visibleToOrganization($orgId)->where('category', 'pv_panel')->findOrFail($data['panel_id']);
        $inverter = EquipmentItem::visibleToOrganization($orgId)->where('category', 'inverter')->findOrFail($data['inverter_id']);

        $pSpecs = $panel->specs_json ?? [];
        $iSpecs = $inverter->specs_json ?? [];

        $energyRun = $this->runner->latestRun($building, 'energy_balance');
        $batteryRun = $this->runner->latestRun($building, 'battery_sizing');
        $normData = $this->runner->resolveNormProfileData($building);

        $result = $this->compatibilityEngine->evaluate(new CompatibilityInput(
            panelWp: isset($pSpecs['power_wp']) ? (float) $pSpecs['power_wp'] : null,
            panelVocV: isset($pSpecs['voc_v']) ? (float) $pSpecs['voc_v'] : null,
            panelVmppV: isset($pSpecs['vmpp_v']) ? (float) $pSpecs['vmpp_v'] : null,
            panelIscA: isset($pSpecs['isc_a']) ? (float) $pSpecs['isc_a'] : null,
            panelImppA: isset($pSpecs['impp_a']) ? (float) $pSpecs['impp_a'] : null,
            panelTempCoeffVocPctPerC: isset($pSpecs['temp_coeff_voc_pct']) ? (float) $pSpecs['temp_coeff_voc_pct'] : null,
            panelTempCoeffVmppPctPerC: isset($pSpecs['temp_coeff_vmpp_pct']) ? (float) $pSpecs['temp_coeff_vmpp_pct'] : null,
            panelNoctC: isset($pSpecs['noct_c']) ? (float) $pSpecs['noct_c'] : null,
            panelMaxSeriesFuseA: isset($pSpecs['max_series_fuse_a']) ? (float) $pSpecs['max_series_fuse_a'] : null,
            panelsPerString: (int) $data['panels_per_string'],
            stringsPerMppt: (int) $data['strings_per_mppt'],
            usedMpptCount: (int) $data['used_mppt_count'],
            siteTempMinC: $project->site_temp_min_c !== null ? (float) $project->site_temp_min_c : null,
            siteTempMaxC: $project->site_temp_max_c !== null ? (float) $project->site_temp_max_c : null,
            inverterRatedAcW: isset($iSpecs['rated_power_w']) ? (float) $iSpecs['rated_power_w'] : null,
            inverterSurgeW: isset($iSpecs['surge_power_w']) ? (float) $iSpecs['surge_power_w'] : null,
            inverterPhaseType: $iSpecs['phase_type'] ?? null,
            inverterMaxPvPowerW: isset($iSpecs['max_pv_power_w']) ? (float) $iSpecs['max_pv_power_w'] : null,
            inverterMaxDcVoltageV: isset($iSpecs['max_dc_voltage_v']) ? (float) $iSpecs['max_dc_voltage_v'] : null,
            inverterMpptMinV: isset($iSpecs['mppt_min_v']) ? (float) $iSpecs['mppt_min_v'] : null,
            inverterMpptMaxV: isset($iSpecs['mppt_max_v']) ? (float) $iSpecs['mppt_max_v'] : null,
            inverterMpptMaxCurrentA: isset($iSpecs['mppt_max_current_a']) ? (float) $iSpecs['mppt_max_current_a'] : null,
            inverterMpptMaxIscA: isset($iSpecs['mppt_max_isc_a']) ? (float) $iSpecs['mppt_max_isc_a'] : null,
            inverterMpptTrackers: isset($iSpecs['mppt_trackers']) ? (int) $iSpecs['mppt_trackers'] : null,
            inverterBatteryVoltageV: isset($iSpecs['battery_voltage_v']) ? (float) $iSpecs['battery_voltage_v'] : null,
            inverterMaxChargeCurrentA: isset($iSpecs['max_charge_current_a']) ? (float) $iSpecs['max_charge_current_a'] : null,
            inverterMaxDischargeCurrentA: isset($iSpecs['max_discharge_current_a']) ? (float) $iSpecs['max_discharge_current_a'] : null,
            buildingPhaseType: $building->phase_type,
            buildingDemandPowerW: isset($energyRun?->outputs_json['active_demand_power_w']) ? (float) $energyRun->outputs_json['active_demand_power_w'] : null,
            buildingPeakPowerW: isset($energyRun?->outputs_json['peak_startup_power_w']) ? (float) $energyRun->outputs_json['peak_startup_power_w'] : null,
            batteryBusVoltageV: isset($batteryRun?->outputs_json['bus_voltage_v']) ? (float) $batteryRun->outputs_json['bus_voltage_v'] : null,
            batteryBmsMaxChargeA: isset($batteryRun?->outputs_json['bms_max_charge_current_a']) ? (float) $batteryRun->outputs_json['bms_max_charge_current_a'] : null,
            batteryBmsMaxDischargeA: isset($batteryRun?->outputs_json['bms_max_discharge_current_a']) ? (float) $batteryRun->outputs_json['bms_max_discharge_current_a'] : null,
        ), $normData);

        $run = $this->runner->persistRun(
            $building,
            $result,
            $request->user(),
            $normData,
            [
                'panel_equipment_id' => $panel->id,
                'inverter_equipment_id' => $inverter->id,
                'energy_balance_run_id' => $energyRun?->id,
                'battery_sizing_run_id' => $batteryRun?->id,
            ]
        );

        return redirect()->route('projects.buildings.solar.show', [$project, $building, 'tab' => 'compatibility'])
            ->with('success', "Analyse de compatibilité v{$run->version_number} terminée ({$run->status}).");
    }

    public function runChargeController(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'controller_type' => ['required', Rule::in(['MPPT', 'PWM'])],
            'panel_id' => ['required', 'integer'],
            'controller_id' => ['nullable', 'integer'],
            'battery_bus_voltage_v' => ['required', 'numeric', 'in:12,24,48,96'],
            'panels_per_string' => ['required', 'integer', 'min:1', 'max:30'],
            'parallel_strings' => ['required', 'integer', 'min:1', 'max:30'],
            'safety_factor' => ['nullable', 'numeric', 'between:1.0,1.5'],
        ]);

        $orgId = $project->organization_id;
        $panel = EquipmentItem::visibleToOrganization($orgId)->where('category', 'pv_panel')->findOrFail($data['panel_id']);
        $controller = ! empty($data['controller_id'])
            ? EquipmentItem::visibleToOrganization($orgId)->where('category', 'mppt_controller')->findOrFail($data['controller_id'])
            : null;

        $pSpecs = $panel->specs_json ?? [];
        $cSpecs = $controller?->specs_json ?? [];
        $normData = $this->runner->resolveNormProfileData($building);

        $result = $this->chargeControllerEngine->calculate(new ChargeControllerInput(
            controllerType: $data['controller_type'],
            batteryBusVoltageV: (float) $data['battery_bus_voltage_v'],
            panelPowerWp: isset($pSpecs['power_wp']) ? (float) $pSpecs['power_wp'] : null,
            panelVocV: isset($pSpecs['voc_v']) ? (float) $pSpecs['voc_v'] : null,
            panelVmppV: isset($pSpecs['vmpp_v']) ? (float) $pSpecs['vmpp_v'] : null,
            panelIscA: isset($pSpecs['isc_a']) ? (float) $pSpecs['isc_a'] : null,
            panelImppA: isset($pSpecs['impp_a']) ? (float) $pSpecs['impp_a'] : null,
            panelTempCoeffVocPctPerC: isset($pSpecs['temp_coeff_voc_pct']) ? (float) $pSpecs['temp_coeff_voc_pct'] : null,
            panelTempCoeffVmppPctPerC: isset($pSpecs['temp_coeff_vmpp_pct']) ? (float) $pSpecs['temp_coeff_vmpp_pct'] : null,
            panelNoctC: isset($pSpecs['noct_c']) ? (float) $pSpecs['noct_c'] : null,
            panelsPerString: (int) $data['panels_per_string'],
            parallelStrings: (int) $data['parallel_strings'],
            siteTempMinC: $project->site_temp_min_c !== null ? (float) $project->site_temp_min_c : null,
            siteTempMaxC: $project->site_temp_max_c !== null ? (float) $project->site_temp_max_c : null,
            controllerMaxInputVoltageV: isset($cSpecs['max_dc_voltage_v']) ? (float) $cSpecs['max_dc_voltage_v'] : null,
            controllerMpptMinV: isset($cSpecs['mppt_min_v']) ? (float) $cSpecs['mppt_min_v'] : null,
            controllerMpptMaxV: isset($cSpecs['mppt_max_v']) ? (float) $cSpecs['mppt_max_v'] : null,
            controllerMaxChargeCurrentA: isset($cSpecs['max_charge_current_a']) ? (float) $cSpecs['max_charge_current_a'] : null,
            controllerMaxPvPowerW: isset($cSpecs['max_pv_power_w']) ? (float) $cSpecs['max_pv_power_w'] : null,
            controllerBatteryVoltageV: isset($cSpecs['battery_voltage_v']) ? (float) $cSpecs['battery_voltage_v'] : null,
            controllerEfficiencyPct: isset($cSpecs['efficiency_pct']) ? (float) $cSpecs['efficiency_pct'] : 98.0,
            safetyFactor: (float) ($data['safety_factor'] ?? $normData->pvIscSafetyFactor),
        ), $normData);

        $run = $this->runner->persistRun(
            $building,
            $result,
            $request->user(),
            $normData,
            [
                'panel_equipment_id' => $panel->id,
                'controller_equipment_id' => $controller?->id,
            ]
        );

        return redirect()->route('projects.buildings.solar.show', [$project, $building, 'tab' => 'controller'])
            ->with('success', "Dimensionnement régulateur {$data['controller_type']} v{$run->version_number} enregistré ({$run->status}).");
    }
}
