<?php

declare(strict_types=1);

namespace App\Domains\LowVoltage\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\LowVoltage\Services\LowVoltageStudyService;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\LowVoltage\DTO\SecuritySystemInput;
use App\Engine\LowVoltage\DTO\VideoSurveillanceInput;
use App\Engine\LowVoltage\SecuritySystemEngine;
use App\Engine\LowVoltage\VideoSurveillanceEngine;
use App\Engine\Support\EngineResult;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;
use Inertia\Inertia;
use Inertia\Response;

/** Courants faibles : vidéosurveillance, contrôle d'accès, alarme, interphone, détection incendie. */
class LowVoltageStudyController extends Controller
{
    public function __construct(
        private readonly LowVoltageStudyService $service,
        private readonly StudyRunnerService $runner,
        private readonly VideoSurveillanceEngine $video,
        private readonly SecuritySystemEngine $security,
    ) {}

    public function show(Request $request, Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.view'), 403);

        $categories = array_values(array_unique(array_merge(...array_values(LowVoltageStudyService::EQUIPMENT_CATEGORIES))));

        return Inertia::render('LowVoltage/Show', [
            'project' => $project->load('client:id,name'),
            'building' => $building,
            'runs' => $this->service->currentRuns($building),
            'syncedModules' => $building->appliances()->whereNotNull('source_module')->distinct()->pluck('source_module'),
            'catalog' => EquipmentItem::visibleToOrganization($project->organization_id)
                ->where('is_active', true)
                ->whereIn('category', $categories)
                ->orderBy('manufacturer')->orderBy('model')
                ->get(['id', 'category', 'manufacturer', 'model', 'unit_price_usd', 'unit_label', 'specs_json']),
            'equipmentCategories' => LowVoltageStudyService::EQUIPMENT_CATEGORIES,
        ]);
    }

    public function run(Request $request, Project $project, Building $building, string $system): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && isset(LowVoltageStudyService::MODULES[$system]), 404);
        $this->authorize('view', $building);
        abort_unless($request->user()->can('studies.run'), 403);

        $result = $system === VideoSurveillanceEngine::MODULE_TYPE
            ? $this->runVideo($request, $project)
            : $this->runSecurity($request, $project, $system);
        $run = $this->runner->persistRun($building, $result, $request->user());

        return $this->back($project, $building, $system)
            ->with('success', LowVoltageStudyService::MODULES[$system]." : étude v{$run->version_number} calculée.");
    }

    /** Reporte la consommation de l'étude dans le bilan énergétique du bâtiment. */
    public function syncEnergy(Request $request, Project $project, Building $building, string $system): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && isset(LowVoltageStudyService::MODULES[$system]), 404);
        $this->authorize('update', $building);

        $run = $this->runner->latestRun($building, $system);
        abort_if($run === null, 404);
        if (in_array($run->status, ['invalid', 'incomplete'], true)) {
            return $this->back($project, $building, $system)->with('warning', 'Corrigez l’étude avant de reporter sa consommation.');
        }
        $count = $this->service->syncEnergy($building, $run);

        return $count > 0
            ? $this->back($project, $building, $system)->with('success', "Bilan énergétique mis à jour : {$count} ligne(s). Relancez le bilan, puis l’étude solaire.")
            : $this->back($project, $building, $system)->with('warning', 'Aucune consommation à reporter : renseignez les puissances ou les courants.');
    }

    private function back(Project $project, Building $building, string $system): RedirectResponse
    {
        return redirect()->route('projects.buildings.low-voltage.show', [$project, $building, 'tab' => $system]);
    }

    private function runVideo(Request $request, Project $project): EngineResult
    {
        $d = $request->validate([
            'technology' => ['required', Rule::in(['ip', 'analog'])],
            'cameras' => ['required', 'array', 'min:1', 'max:30'],
            'cameras.*.name' => ['required', 'string', 'max:120'],
            'cameras.*.quantity' => ['required', 'integer', 'between:0,1000'],
            'cameras.*.bitrate_mbps' => ['required', 'numeric', 'gt:0', 'max:100'],
            'cameras.*.hours_per_day' => ['required', 'numeric', 'gt:0', 'max:24'],
            'cameras.*.power_w' => ['nullable', 'numeric', 'gt:0', 'max:200'],
            'cameras.*.avg_cable_m' => ['required', 'numeric', 'between:0,5000'],
            'cameras.*.max_cable_m' => ['nullable', 'numeric', 'between:0,5000'],
            'cameras.*.equipment_item_id' => ['nullable', 'integer', $this->equipment($project, ['camera'])],
            'retention_days' => ['required', 'integer', 'between:1,730'],
            'storage_margin_pct' => ['required', 'numeric', 'between:0,100'],
            'mirrored' => ['boolean'],
            'disk_size_tb' => ['required', 'numeric', 'between:0.1,60'],
            'recorder_channels' => ['nullable', 'integer', 'between:1,512'],
            'recorder_max_bandwidth_mbps' => ['nullable', 'numeric', 'gt:0', 'max:100000'],
            'recorder_disk_bays' => ['nullable', 'integer', 'between:1,64'],
            'recorder_max_disk_tb' => ['nullable', 'numeric', 'gt:0', 'max:100'],
            'recorder_power_w' => ['nullable', 'numeric', 'between:0,5000'],
            'switch_poe_ports' => ['required', 'integer', 'between:1,96'],
            'switch_poe_budget_w' => ['nullable', 'numeric', 'gt:0', 'max:10000'],
            'switch_power_w' => ['nullable', 'numeric', 'between:0,1000'],
            'power_reserve_pct' => ['required', 'numeric', 'between:0,100'],
            'power_supply_current_a' => ['required', 'numeric', 'gt:0', 'max:100'],
            'cable_slack_pct' => ['required', 'numeric', 'between:0,100'],
            'equipment_ids.recorder' => ['nullable', 'integer', $this->equipment($project, ['video_recorder'])],
            'equipment_ids.disk' => ['nullable', 'integer', $this->equipment($project, ['storage_disk'])],
            'equipment_ids.switch' => ['nullable', 'integer', $this->equipment($project, ['network'])],
            'equipment_ids.cable' => ['nullable', 'integer', $this->equipment($project, ['cable'])],
        ]);

        return $this->video->calculate(new VideoSurveillanceInput(
            cameras: array_map(fn (array $c): array => [
                'name' => $c['name'],
                'quantity' => (int) $c['quantity'],
                'bitrate_mbps' => (float) $c['bitrate_mbps'],
                'hours_per_day' => (float) $c['hours_per_day'],
                'power_w' => $this->float($c['power_w'] ?? null),
                'avg_cable_m' => (float) $c['avg_cable_m'],
                'max_cable_m' => $this->float($c['max_cable_m'] ?? null),
                'equipment_item_id' => $this->int($c['equipment_item_id'] ?? null),
            ], array_values($d['cameras'])),
            technology: $d['technology'],
            retentionDays: (int) $d['retention_days'],
            storageMarginPct: (float) $d['storage_margin_pct'],
            mirrored: (bool) ($d['mirrored'] ?? false),
            diskSizeTb: (float) $d['disk_size_tb'],
            recorderChannels: $this->int($d['recorder_channels'] ?? null),
            recorderMaxBandwidthMbps: $this->float($d['recorder_max_bandwidth_mbps'] ?? null),
            recorderDiskBays: $this->int($d['recorder_disk_bays'] ?? null),
            recorderMaxDiskTb: $this->float($d['recorder_max_disk_tb'] ?? null),
            recorderPowerW: $this->float($d['recorder_power_w'] ?? null),
            switchPoePorts: (int) $d['switch_poe_ports'],
            switchPoeBudgetW: $this->float($d['switch_poe_budget_w'] ?? null),
            switchPowerW: $this->float($d['switch_power_w'] ?? null),
            powerReservePct: (float) $d['power_reserve_pct'],
            powerSupplyCurrentA: (float) $d['power_supply_current_a'],
            cableSlackPct: (float) $d['cable_slack_pct'],
            equipmentIds: array_map($this->int(...), $d['equipment_ids'] ?? []),
        ));
    }

    private function runSecurity(Request $request, Project $project, string $system): EngineResult
    {
        $devices = array_values(array_diff(LowVoltageStudyService::EQUIPMENT_CATEGORIES[$system], ['battery', 'cable']));
        $d = $request->validate([
            'devices' => ['required', 'array', 'min:1', 'max:40'],
            'devices.*.name' => ['required', 'string', 'max:120'],
            'devices.*.quantity' => ['required', 'integer', 'between:0,5000'],
            'devices.*.points' => ['required', 'integer', 'between:0,20'],
            'devices.*.standby_ma' => ['nullable', 'numeric', 'between:0,20000'],
            'devices.*.alarm_ma' => ['nullable', 'numeric', 'between:0,20000'],
            'devices.*.avg_cable_m' => ['required', 'numeric', 'between:0,5000'],
            'devices.*.equipment_item_id' => ['nullable', 'integer', $this->equipment($project, $devices)],
            'panel_capacity' => ['nullable', 'integer', 'between:1,10000'],
            'panel_standby_ma' => ['nullable', 'numeric', 'between:0,20000'],
            'panel_alarm_ma' => ['nullable', 'numeric', 'between:0,20000'],
            'supply_voltage_v' => ['required', Rule::in([12, 24, 48])],
            'standby_hours' => ['required', 'numeric', 'between:0,168'],
            'alarm_minutes' => ['required', 'numeric', 'between:0,1440'],
            'battery_unit_ah' => ['required', 'numeric', 'gt:0', 'max:300'],
            'cable_slack_pct' => ['required', 'numeric', 'between:0,100'],
            'equipment_ids.panel' => ['nullable', 'integer', $this->equipment($project, $devices)],
            'equipment_ids.battery' => ['nullable', 'integer', $this->equipment($project, ['battery'])],
            'equipment_ids.cable' => ['nullable', 'integer', $this->equipment($project, ['cable'])],
        ]);

        return $this->security->calculate(new SecuritySystemInput(
            system: $system,
            devices: array_map(fn (array $c): array => [
                'name' => $c['name'],
                'quantity' => (int) $c['quantity'],
                'points' => (int) $c['points'],
                'standby_ma' => $this->float($c['standby_ma'] ?? null),
                'alarm_ma' => $this->float($c['alarm_ma'] ?? null),
                'avg_cable_m' => (float) $c['avg_cable_m'],
                'equipment_item_id' => $this->int($c['equipment_item_id'] ?? null),
            ], array_values($d['devices'])),
            panelCapacity: $this->int($d['panel_capacity'] ?? null),
            panelStandbyMa: $this->float($d['panel_standby_ma'] ?? null),
            panelAlarmMa: $this->float($d['panel_alarm_ma'] ?? null),
            supplyVoltageV: (int) $d['supply_voltage_v'],
            standbyHours: (float) $d['standby_hours'],
            alarmMinutes: (float) $d['alarm_minutes'],
            batteryUnitAh: (float) $d['battery_unit_ah'],
            cableSlackPct: (float) $d['cable_slack_pct'],
            equipmentIds: array_map($this->int(...), $d['equipment_ids'] ?? []),
        ));
    }

    /**
     * Article actif du catalogue, visible par l'organisation du projet et de la bonne catégorie.
     *
     * @param  array<int, string>  $categories
     */
    private function equipment(Project $project, array $categories): Exists
    {
        return Rule::exists(EquipmentItem::class, 'id')->where(function ($query) use ($project, $categories): void {
            $query->whereNull('deleted_at')->whereIn('category', $categories)
                ->where(fn ($q) => $q->whereNull('organization_id')->orWhere('organization_id', $project->organization_id));
        });
    }

    private function float(mixed $value): ?float
    {
        return $value === null || $value === '' ? null : (float) $value;
    }

    private function int(mixed $value): ?int
    {
        return $value === null || $value === '' ? null : (int) $value;
    }
}
