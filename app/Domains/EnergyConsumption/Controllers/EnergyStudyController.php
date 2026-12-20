<?php

declare(strict_types=1);

namespace App\Domains\EnergyConsumption\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\EnergyConsumption\Models\Appliance;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Energy\DTO\ApplianceInput;
use App\Engine\Energy\DTO\EnergyBalanceInput;
use App\Engine\Energy\EnergyBalanceEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class EnergyStudyController extends Controller
{
    public function __construct(
        private readonly EnergyBalanceEngine $engine,
        private readonly StudyRunnerService $runner,
    ) {}

    public function show(Request $request, Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.view'), 403);

        $building->load(['appliances' => fn ($q) => $q->orderBy('id')]);
        $currentRun = $this->runner->latestRun($building, 'energy_balance');
        $history = CalculationRun::where('building_id', $building->id)
            ->where('module_type', 'energy_balance')
            ->orderByDesc('version_number')
            ->limit(10)
            ->get(['id', 'version_number', 'status', 'engine_version', 'summary_metrics_json', 'created_at']);

        return Inertia::render('Energy/Show', [
            'project' => $project->load('client:id,name'),
            'building' => $building,
            'appliances' => $building->appliances,
            'applianceLibrary' => \App\Domains\EnergyConsumption\Models\ApplianceTemplate::pickerList($project->organization_id),
            'currentRun' => $currentRun,
            'history' => $history,
        ]);
    }

    public function storeAppliance(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('update', $building);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category' => ['required', Rule::in(['lighting', 'cooling', 'it_office', 'motor', 'hvac', 'medical', 'kitchen', 'process', 'other'])],
            'load_type' => ['required', Rule::in(['AC', 'DC'])],
            'rated_power_w' => ['required', 'numeric', 'gt:0', 'max:10000000'],
            'voltage_v' => ['nullable', 'numeric', 'between:12,1500'],
            'nominal_current_a' => ['nullable', 'numeric', 'gt:0', 'max:10000'],
            'power_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'startup_factor' => ['required', 'numeric', 'gte:1', 'lte:12'],
            'quantity' => ['required', 'integer', 'min:1', 'max:10000'],
            'daily_hours' => ['required', 'numeric', 'gte:0', 'lte:24'],
            'usage_days_per_week' => ['nullable', 'integer', 'between:1,7'],
            'utilization_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'simultaneity_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'priority' => ['required', Rule::in(['critical', 'normal', 'deferrable'])],
            'hourly_profile_json' => ['nullable', 'array', 'size:24'],
            'hourly_profile_json.*' => ['numeric', 'gte:0', 'lte:1'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $building->appliances()->create($data);

        return redirect()->route('projects.buildings.energy.show', [$project, $building])
            ->with('success', "Appareil « {$data['name']} » ajouté au bilan.");
    }

    public function updateAppliance(Request $request, Project $project, Building $building, Appliance $appliance): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $appliance->building_id === $building->id, 404);
        $this->authorize('update', $building);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category' => ['required', Rule::in(['lighting', 'cooling', 'it_office', 'motor', 'hvac', 'medical', 'kitchen', 'process', 'other'])],
            'load_type' => ['required', Rule::in(['AC', 'DC'])],
            'rated_power_w' => ['required', 'numeric', 'gt:0', 'max:10000000'],
            'voltage_v' => ['nullable', 'numeric', 'between:12,1500'],
            'nominal_current_a' => ['nullable', 'numeric', 'gt:0', 'max:10000'],
            'power_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'startup_factor' => ['required', 'numeric', 'gte:1', 'lte:12'],
            'quantity' => ['required', 'integer', 'min:1', 'max:10000'],
            'daily_hours' => ['required', 'numeric', 'gte:0', 'lte:24'],
            'usage_days_per_week' => ['nullable', 'integer', 'between:1,7'],
            'utilization_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'simultaneity_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'priority' => ['required', Rule::in(['critical', 'normal', 'deferrable'])],
            'hourly_profile_json' => ['nullable', 'array', 'size:24'],
            'hourly_profile_json.*' => ['numeric', 'gte:0', 'lte:1'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $appliance->update($data);

        return redirect()->route('projects.buildings.energy.show', [$project, $building])
            ->with('success', "Appareil « {$appliance->name} » mis à jour.");
    }

    public function destroyAppliance(Project $project, Building $building, Appliance $appliance): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $appliance->building_id === $building->id, 404);
        $this->authorize('update', $building);

        $appliance->delete();

        return redirect()->route('projects.buildings.energy.show', [$project, $building])
            ->with('success', 'Appareil retiré du bilan.');
    }

    public function run(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'global_simultaneity_factor' => ['nullable', 'numeric', 'gt:0', 'lte:1'],
        ]);

        $appliances = $building->appliances()->get()->map(
            static fn (Appliance $a): ApplianceInput => new ApplianceInput(
                name: $a->name,
                category: $a->category,
                loadType: $a->load_type,
                ratedPowerW: (float) $a->rated_power_w,
                powerFactor: (float) $a->power_factor,
                startupFactor: (float) $a->startup_factor,
                quantity: (int) $a->quantity,
                dailyHours: (float) $a->daily_hours,
                utilizationFactor: (float) $a->utilization_factor,
                simultaneityFactor: (float) $a->simultaneity_factor,
                priority: $a->priority,
                hourlyProfile: $a->hourly_profile_json,
                voltageV: $a->voltage_v !== null ? (float) $a->voltage_v : null,
                nominalCurrentA: $a->nominal_current_a !== null ? (float) $a->nominal_current_a : null,
                usageDaysPerWeek: (int) ($a->usage_days_per_week ?? 7),
            )
        )->all();

        $result = $this->engine->calculate(new EnergyBalanceInput(
            appliances: $appliances,
            globalSimultaneityFactor: (float) ($data['global_simultaneity_factor'] ?? 1.0),
        ));

        $normData = $this->runner->resolveNormProfileData($building);
        $run = $this->runner->persistRun($building, $result, $request->user(), $normData);

        return redirect()->route('projects.buildings.energy.show', [$project, $building])
            ->with('success', "Bilan énergétique v{$run->version_number} calculé (statut : {$run->status}).");
    }
}
