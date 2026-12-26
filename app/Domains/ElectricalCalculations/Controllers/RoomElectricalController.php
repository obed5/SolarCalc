<?php

declare(strict_types=1);

namespace App\Domains\ElectricalCalculations\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Electrical\DTO\RoomElectricalInput;
use App\Engine\Electrical\RoomElectricalEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Étude électrique pièce par pièce : prises, éclairage, circuits dédiés, tableau et matériel. */
class RoomElectricalController extends Controller
{
    private const EQUIPMENT_CATEGORIES = ['protection', 'cable', 'accessory', 'network'];

    public function __construct(
        private readonly RoomElectricalEngine $engine,
        private readonly StudyRunnerService $runner,
    ) {}

    public function show(Request $request, Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.view'), 403);

        return Inertia::render('RoomElectrical/Show', [
            'project' => $project->load('client:id,name'),
            'building' => $building,
            'run' => $this->runner->latestRun($building, RoomElectricalEngine::MODULE_TYPE),
            'roomTypes' => RoomElectricalEngine::ROOM_TYPES,
            'loadKinds' => array_map(static fn (array $k): string => $k['label'], RoomElectricalEngine::LOAD_KINDS),
            'defaultAmbientTempC' => $this->runner->resolveNormProfileData($building)->defaultAmbientTempC,
            'catalog' => EquipmentItem::visibleToOrganization($project->organization_id)
                ->where('is_active', true)
                ->whereIn('category', self::EQUIPMENT_CATEGORIES)
                ->orderBy('category')->orderBy('manufacturer')->orderBy('model')
                ->get(['id', 'category', 'manufacturer', 'model', 'unit_price_usd', 'unit_label', 'specs_json']),
        ]);
    }

    public function run(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $d = $request->validate([
            'rooms' => ['required', 'array', 'min:1', 'max:80'],
            'rooms.*.name' => ['required', 'string', 'max:80'],
            'rooms.*.type' => ['required', Rule::in(array_keys(RoomElectricalEngine::ROOM_TYPES))],
            'rooms.*.quantity' => ['required', 'integer', 'between:1,50'],
            'rooms.*.area_m2' => ['required', 'numeric', 'gt:0', 'max:5000'],
            'rooms.*.distance_m' => ['required', 'numeric', 'gt:0', 'max:500'],
            'rooms.*.sockets' => ['required', 'integer', 'between:0,200'],
            'rooms.*.lights' => ['required', 'integer', 'between:0,200'],
            'rooms.*.switches' => ['required', 'integer', 'between:0,100'],
            'rooms.*.data_outlets' => ['required', 'integer', 'between:0,200'],
            'loads' => ['nullable', 'array', 'max:60'],
            'loads.*.name' => ['required', 'string', 'max:80'],
            'loads.*.kind' => ['required', Rule::in(array_keys(RoomElectricalEngine::LOAD_KINDS))],
            'loads.*.quantity' => ['required', 'integer', 'between:1,50'],
            'loads.*.power_w' => ['required', 'numeric', 'gt:0', 'max:100000'],
            'loads.*.distance_m' => ['required', 'numeric', 'gt:0', 'max:500'],
            'loads.*.three_phase' => ['boolean'],
            'socket_circuit' => ['required', Rule::in(['16', '20'])],
            'light_point_w' => ['required', 'numeric', 'gt:0', 'max:500'],
            'rcd_policy' => ['required', Rule::in(['mixed', 'all_a'])],
            'breaker_poles' => ['required', Rule::in(['1p', '1pn', '2p'])],
            'wiring' => ['required', Rule::in(['wires', 'cable'])],
            'surge_protection' => ['boolean'],
            'row_modules' => ['required', Rule::in([12, 13, 18, 24])],
            'reserve_pct' => ['required', 'numeric', 'between:0,100'],
            'socket_diversity_pct' => ['required', 'numeric', 'between:1,100'],
            'load_diversity_pct' => ['required', 'numeric', 'between:1,100'],
            'ambient_temp_c' => ['required', 'numeric', 'between:-20,60'],
            'grouped_circuits' => ['required', 'integer', 'between:1,20'],
            'meters_per_point' => ['required', 'numeric', 'between:0,50'],
            'cable_slack_pct' => ['required', 'numeric', 'between:0,100'],
            'equipment_ids' => ['nullable', 'array', 'max:100'],
            'equipment_ids.*' => ['nullable', 'integer', Rule::exists(EquipmentItem::class, 'id')->where(function ($query) use ($project): void {
                $query->whereNull('deleted_at')->whereIn('category', self::EQUIPMENT_CATEGORIES)
                    ->where(fn ($q) => $q->whereNull('organization_id')->orWhere('organization_id', $project->organization_id));
            })],
        ]);

        $norm = $this->runner->resolveNormProfileData($building);
        $result = $this->engine->calculate(new RoomElectricalInput(
            rooms: array_map(static fn (array $r): array => [
                'name' => $r['name'],
                'type' => $r['type'],
                'quantity' => (int) $r['quantity'],
                'area_m2' => (float) $r['area_m2'],
                'distance_m' => (float) $r['distance_m'],
                'sockets' => (int) $r['sockets'],
                'lights' => (int) $r['lights'],
                'switches' => (int) $r['switches'],
                'data_outlets' => (int) $r['data_outlets'],
            ], array_values($d['rooms'])),
            loads: array_map(static fn (array $l): array => [
                'name' => $l['name'],
                'kind' => $l['kind'],
                'quantity' => (int) $l['quantity'],
                'power_w' => (float) $l['power_w'],
                'distance_m' => (float) $l['distance_m'],
                'three_phase' => (bool) ($l['three_phase'] ?? false),
            ], array_values($d['loads'] ?? [])),
            threePhase: $building->phase_type === 'three_phase',
            socketCircuit: (string) $d['socket_circuit'],
            lightPointW: (float) $d['light_point_w'],
            rcdPolicy: $d['rcd_policy'],
            breakerPoles: $d['breaker_poles'],
            wiring: $d['wiring'],
            surgeProtection: (bool) ($d['surge_protection'] ?? false),
            rowModules: (int) $d['row_modules'],
            reservePct: (float) $d['reserve_pct'],
            socketDiversityPct: (float) $d['socket_diversity_pct'],
            loadDiversityPct: (float) $d['load_diversity_pct'],
            ambientTempC: (float) $d['ambient_temp_c'],
            groupedCircuits: (int) $d['grouped_circuits'],
            metersPerPoint: (float) $d['meters_per_point'],
            cableSlackPct: (float) $d['cable_slack_pct'],
            equipmentIds: array_map(intval(...), array_filter($d['equipment_ids'] ?? [])),
        ), $norm);
        $run = $this->runner->persistRun($building, $result, $request->user(), $norm);

        return redirect()->route('projects.buildings.rooms.show', [$project, $building])
            ->with('success', "Étude par pièce v{$run->version_number} calculée.");
    }
}
