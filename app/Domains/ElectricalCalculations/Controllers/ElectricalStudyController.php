<?php

declare(strict_types=1);

namespace App\Domains\ElectricalCalculations\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalCalculations\Models\ElectricalCircuit;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Electrical\DTO\CircuitInput;
use App\Engine\Electrical\DTO\EarthingInput;
use App\Engine\Electrical\DTO\ElectricalStudyInput;
use App\Engine\Electrical\ElectricalCalculationEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ElectricalStudyController extends Controller
{
    public function __construct(
        private readonly ElectricalCalculationEngine $engine,
        private readonly StudyRunnerService $runner,
    ) {}

    public function show(Request $request, Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.view'), 403);

        return Inertia::render('ElectricalCalc/Show', [
            'project' => $project->load(['client:id,name', 'normProfile']),
            'building' => $building,
            'circuits' => $building->electricalCircuits()->orderBy('code')->get(),
            'currentRun' => $this->runner->latestRun($building, 'electrical_calc'),
        ]);
    }

    public function storeCircuit(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('update', $building);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:40',
                Rule::unique('electrical_circuits', 'code')->where('building_id', $building->id),
            ],
            'name' => ['required', 'string', 'max:255'],
            'circuit_type' => ['required', Rule::in(['lighting', 'socket', 'motor', 'hvac', 'pv_dc', 'battery_dc', 'inverter_ac', 'feeder', 'control'])],
            'phase_assignment' => ['required', Rule::in(['L1', 'L2', 'L3', 'L1L2L3', 'DC'])],
            'voltage_v' => ['required', 'numeric', 'between:12,1500'],
            'power_w' => ['required', 'numeric', 'gt:0', 'max:10000000'],
            'power_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'length_m' => ['required', 'numeric', 'gt:0', 'max:5000'],
            'conductor_material' => ['required', Rule::in(['Cu', 'Al'])],
            'insulation_type' => ['required', Rule::in(['PVC', 'XLPE'])],
            'installation_method' => ['required', Rule::in(['B1', 'B2', 'C', 'E', 'D'])],
            'ambient_temp_c' => ['required', 'numeric', 'between:-20,65'],
            'grouping_circuits_count' => ['required', 'integer', 'min:1', 'max:20'],
        ]);

        $data['code'] = strtoupper($data['code']);
        $building->electricalCircuits()->create($data);

        return redirect()->route('projects.buildings.electrical.show', [$project, $building])
            ->with('success', "Circuit {$data['code']} ajouté.");
    }

    public function updateCircuit(Request $request, Project $project, Building $building, ElectricalCircuit $circuit): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $circuit->building_id === $building->id, 404);
        $this->authorize('update', $building);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:40',
                Rule::unique('electrical_circuits', 'code')
                    ->where('building_id', $building->id)
                    ->ignore($circuit->id),
            ],
            'name' => ['required', 'string', 'max:255'],
            'circuit_type' => ['required', Rule::in(['lighting', 'socket', 'motor', 'hvac', 'pv_dc', 'battery_dc', 'inverter_ac', 'feeder', 'control'])],
            'phase_assignment' => ['required', Rule::in(['L1', 'L2', 'L3', 'L1L2L3', 'DC'])],
            'voltage_v' => ['required', 'numeric', 'between:12,1500'],
            'power_w' => ['required', 'numeric', 'gt:0', 'max:10000000'],
            'power_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'length_m' => ['required', 'numeric', 'gt:0', 'max:5000'],
            'conductor_material' => ['required', Rule::in(['Cu', 'Al'])],
            'insulation_type' => ['required', Rule::in(['PVC', 'XLPE'])],
            'installation_method' => ['required', Rule::in(['B1', 'B2', 'C', 'E', 'D'])],
            'ambient_temp_c' => ['required', 'numeric', 'between:-20,65'],
            'grouping_circuits_count' => ['required', 'integer', 'min:1', 'max:20'],
        ]);

        $data['code'] = strtoupper($data['code']);
        $circuit->update($data);

        return redirect()->route('projects.buildings.electrical.show', [$project, $building])
            ->with('success', "Circuit {$circuit->code} mis à jour.");
    }

    public function destroyCircuit(Project $project, Building $building, ElectricalCircuit $circuit): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $circuit->building_id === $building->id, 404);
        $this->authorize('update', $building);

        $circuit->delete();

        return redirect()->route('projects.buildings.electrical.show', [$project, $building])
            ->with('success', 'Circuit supprimé.');
    }

    public function run(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'upstream_icc_ka' => ['nullable', 'numeric', 'between:0.5,100'],
            'soil_resistivity_ohm_m' => ['nullable', 'numeric', 'between:5,5000'],
            'rod_length_m' => ['nullable', 'numeric', 'between:0.5,20'],
            'rod_count' => ['nullable', 'integer', 'between:1,20'],
            'rcd_sensitivity_ma' => ['nullable', 'numeric', 'in:10,30,100,300,500'],
            'measured_resistance_ohm' => ['nullable', 'numeric', 'gt:0', 'max:5000'],
        ]);

        $upstreamIccKa = (float) ($data['upstream_icc_ka'] ?? 6.0);
        $circuitsModels = $building->electricalCircuits()->orderBy('code')->get();

        $circuitInputs = $circuitsModels->map(
            static fn (ElectricalCircuit $c): CircuitInput => new CircuitInput(
                code: $c->code,
                name: $c->name,
                circuitType: $c->circuit_type,
                phaseAssignment: $c->phase_assignment,
                voltageV: (float) $c->voltage_v,
                powerW: (float) $c->power_w,
                powerFactor: (float) $c->power_factor,
                lengthM: (float) $c->length_m,
                conductorMaterial: $c->conductor_material,
                insulationType: $c->insulation_type,
                installationMethod: $c->installation_method,
                ambientTempC: (float) $c->ambient_temp_c,
                groupingCircuitsCount: (int) $c->grouping_circuits_count,
                upstreamIccKa: $upstreamIccKa,
            )
        )->all();

        $earthingInput = new EarthingInput(
            earthingSystem: $building->earthing_system,
            soilResistivityOhmM: isset($data['soil_resistivity_ohm_m']) ? (float) $data['soil_resistivity_ohm_m'] : null,
            rodLengthM: (float) ($data['rod_length_m'] ?? 2.0),
            rodCount: (int) ($data['rod_count'] ?? 2),
            rcdSensitivityMa: (float) ($data['rcd_sensitivity_ma'] ?? 30.0),
            measuredResistanceOhm: isset($data['measured_resistance_ohm']) ? (float) $data['measured_resistance_ohm'] : null,
        );

        $normData = $this->runner->resolveNormProfileData($building);
        $result = $this->engine->calculate(new ElectricalStudyInput(
            circuits: $circuitInputs,
            earthing: $earthingInput,
            buildingPhaseType: $building->phase_type,
        ), $normData);

        $run = DB::transaction(function () use ($building, $result, $request, $normData, $circuitsModels) {
            $run = $this->runner->persistRun($building, $result, $request->user(), $normData);

            $byCode = collect($result->outputs['circuits'] ?? [])->keyBy('code');
            foreach ($circuitsModels as $circuit) {
                $calc = $byCode->get($circuit->code);
                if ($calc && isset($calc['recommended_section_mm2'])) {
                    $circuit->update([
                        'calculated_section_mm2' => $calc['recommended_section_mm2'],
                        'calculated_current_a' => $calc['design_current_a'],
                        'calculated_vdrop_pct' => $calc['voltage_drop_pct'],
                        'calculated_icc_ka' => $calc['icc_end_ka'] ?? null,
                        'last_calculation_run_id' => $run->id,
                    ]);
                }
            }

            return $run;
        });

        return redirect()->route('projects.buildings.electrical.show', [$project, $building])
            ->with('success', "Note de calcul électrique v{$run->version_number} exécutée ({$run->status}).");
    }
}
