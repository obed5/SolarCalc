<?php

declare(strict_types=1);

namespace App\Domains\Simulation\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Support\SiteSolar;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Simulation\DTO\HourlySimulationInput;
use App\Engine\Simulation\HourlySimulationEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SimulationController extends Controller
{
    public function __construct(
        private readonly HourlySimulationEngine $engine,
        private readonly StudyRunnerService $runner,
    ) {}

    public function show(Request $request, Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.view'), 403);

        return Inertia::render('Simulation/Show', [
            'project' => $project->load(['client:id,name', 'normProfile']),
            'building' => $building,
            'energyRun' => $this->runner->latestRun($building, 'energy_balance'),
            'pvRun' => $this->runner->latestRun($building, 'pv_sizing'),
            'batteryRun' => $this->runner->latestRun($building, 'battery_sizing'),
            'simulationRun' => $this->runner->latestRun($building, 'hourly_simulation'),
        ]);
    }

    public function run(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'horizon' => ['required', Rule::in(['24h', '8760h'])],
            'initial_soc_pct' => ['required', 'numeric', 'between:10,100'],
            'has_grid_or_gen_backup' => ['boolean'],
        ]);

        $energyRun = $this->runner->latestRun($building, 'energy_balance');
        $pvRun = $this->runner->latestRun($building, 'pv_sizing');
        $batteryRun = $this->runner->latestRun($building, 'battery_sizing');

        $loadProfile = is_array($energyRun?->outputs_json['hourly_profile_w'] ?? null)
            ? array_map('floatval', $energyRun->outputs_json['hourly_profile_w'])
            : [];

        $installedPvWp = isset($pvRun?->outputs_json['installed_pv_wp'])
            ? (float) $pvRun->outputs_json['installed_pv_wp']
            : null;
        $pr = isset($pvRun?->outputs_json['performance_ratio'])
            ? (float) $pvRun->outputs_json['performance_ratio']
            : 0.78;

        $annualHsp = $project->site_hsp_annual ? (float) $project->site_hsp_annual : null;
        $monthlyHsp = SiteSolar::matchesAnnual($project->site_hsp_monthly_json, $annualHsp) ? $project->site_hsp_monthly_json : null;
        // Journée type : celle du mois le plus faible, sur laquelle l'installation est dimensionnée.
        $hsp = $data['horizon'] === '24h' ? SiteSolar::forSizing($project)['hsp'] : $annualHsp;

        $batCapWh = isset($batteryRun?->outputs_json['installed_energy_kwh'])
            ? (float) $batteryRun->outputs_json['installed_energy_kwh'] * 1000.0
            : 0.0;
        $batDod = isset($batteryRun?->inputs_json['dod_pct'])
            ? (float) $batteryRun->inputs_json['dod_pct']
            : 85.0;
        $batEta = isset($batteryRun?->inputs_json['round_trip_efficiency_pct'])
            ? (float) $batteryRun->inputs_json['round_trip_efficiency_pct']
            : 95.0;
        $maxChgW = isset($batteryRun?->outputs_json['bms_max_charge_power_kw'])
            ? (float) $batteryRun->outputs_json['bms_max_charge_power_kw'] * 1000.0
            : max(3000.0, $batCapWh * 0.5);
        $maxDisW = isset($batteryRun?->outputs_json['bms_max_discharge_power_kw'])
            ? (float) $batteryRun->outputs_json['bms_max_discharge_power_kw'] * 1000.0
            : max(5000.0, $batCapWh * 0.8);

        $result = $this->engine->simulate(new HourlySimulationInput(
            horizon: $data['horizon'],
            installedPvWp: $installedPvWp,
            hspHoursPerDay: $hsp,
            performanceRatio: $pr,
            hourlyLoadProfileW: $loadProfile,
            batteryCapacityWh: $batCapWh,
            batteryDodPct: $batDod,
            batteryRoundTripEfficiencyPct: $batEta,
            batteryMaxChargePowerW: $maxChgW,
            batteryMaxDischargePowerW: $maxDisW,
            initialSocPct: (float) $data['initial_soc_pct'],
            hasGridOrGenBackup: (bool) ($data['has_grid_or_gen_backup'] ?? ($building->system_type !== 'off_grid')),
            monthlyHsp: $monthlyHsp,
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
                'battery_sizing_run_id' => $batteryRun?->id,
            ]
        );

        return redirect()->route('projects.buildings.simulation.show', [$project, $building])
            ->with('success', "Simulation horaire ({$data['horizon']}) v{$run->version_number} terminée ({$run->status}).");
    }
}
