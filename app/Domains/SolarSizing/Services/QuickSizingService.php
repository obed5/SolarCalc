<?php

declare(strict_types=1);

namespace App\Domains\SolarSizing\Services;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Models\Organization;
use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Services\ProjectService;
use App\Domains\Projects\Support\SiteSolar;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationService;
use App\Engine\Compatibility\DTO\CompatibilityInput;
use App\Engine\Compatibility\SystemCompatibilityEngine;
use App\Engine\Energy\DTO\ApplianceInput;
use App\Engine\Energy\DTO\EnergyBalanceInput;
use App\Engine\Energy\EnergyBalanceEngine;
use App\Engine\Solar\BatterySizingEngine;
use App\Engine\Solar\DTO\BatterySizingInput;
use App\Engine\Solar\DTO\PvSizingInput;
use App\Engine\Solar\PvSizingEngine;
use App\Engine\Standards\StandardsLibrary;
use App\Engine\Support\NormProfileData;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Mode rapide « 4 étapes » pour le commercial terrain : client & site → consommation →
 * système → résultat. Il enchaîne les mêmes moteurs que l'étude détaillée (bilan, PV,
 * batteries, compatibilité strings/onduleur, rentabilité) ; seul le choix de l'onduleur et
 * du calepinage des chaînes est automatisé à partir du catalogue. Rien n'est inventé :
 * les caractéristiques viennent des fiches catalogue, le site et les usages du client.
 */
class QuickSizingService
{
    /** Pertes PV par défaut, identiques au formulaire de l'étude détaillée. */
    private const PV_LOSSES = ['soiling' => 3.0, 'temperature' => 8.0, 'mismatch' => 2.0, 'dc_cable' => 2.0, 'inverter_eff' => 95.0];

    /** Utilisé seulement si la fiche de la batterie n'indique pas son rendement. */
    private const DEFAULT_BATTERY_EFFICIENCY_PCT = 95.0;

    public function __construct(
        private readonly EnergyBalanceEngine $energyEngine,
        private readonly PvSizingEngine $pvEngine,
        private readonly BatterySizingEngine $batteryEngine,
        private readonly SystemCompatibilityEngine $compatibilityEngine,
        private readonly StudyRunnerService $runner,
        private readonly QuotationService $quotations,
        private readonly FinancialAnalysisService $financial,
        private readonly ProjectService $projects,
    ) {}

    /**
     * Le calcul (aperçu) n'a besoin que du site, des usages et du matériel : client et projet
     * ne sont exigés qu'à l'enregistrement du devis ($forSave). Le nom du projet est alors
     * proposé automatiquement s'il est laissé vide.
     *
     * @return array<string, mixed>
     */
    public static function rules(int $organizationId, bool $forSave = true): array
    {
        return [
            // Étape 1 — site (client & projet facultatifs pour calculer)
            'client_id' => ['nullable', 'integer', Rule::exists('clients', 'id')->where('organization_id', $organizationId)->whereNull('deleted_at')],
            'client_name' => [...($forSave ? ['required_without:client_id'] : []), 'nullable', 'string', 'max:255'],
            'client_phone' => ['nullable', 'string', 'max:60'],
            'project_name' => ['nullable', 'string', 'max:255'],
            'city' => ['required', 'string', 'max:120'],
            'country' => ['required', 'string', 'max:120'],
            'usage_type' => ['required', Rule::in(['residential', 'commercial', 'industrial', 'healthcare', 'agricultural', 'other'])],
            'hsp_hours_per_day' => ['required', 'numeric', 'between:0.5,10'],
            'solar_data_source' => ['nullable', 'string', 'max:255'],
            ...SiteSolar::monthlyRules('hsp_monthly'),
            'site_temp_min_c' => ['required', 'numeric', 'between:-40,40'],
            'site_temp_max_c' => ['required', 'numeric', 'between:0,60', 'gt:site_temp_min_c'],

            // Étape 2 — consommation
            'consumption_mode' => ['required', Rule::in(['appliances', 'bill'])],
            'appliances' => ['required_if:consumption_mode,appliances', 'array', 'max:60'],
            'appliances.*.name' => ['required', 'string', 'max:120'],
            'appliances.*.category' => ['required', Rule::in(['lighting', 'cooling', 'it_office', 'motor', 'hvac', 'medical', 'kitchen', 'process', 'other'])],
            'appliances.*.rated_power_w' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'appliances.*.quantity' => ['required', 'integer', 'min:1', 'max:1000'],
            'appliances.*.daily_hours' => ['required', 'numeric', 'gt:0', 'lte:24'],
            'appliances.*.utilization_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'appliances.*.startup_factor' => ['required', 'numeric', 'gte:1', 'lte:12'],
            'appliances.*.power_factor' => ['nullable', 'numeric', 'gt:0', 'lte:1'],
            'appliances.*.period' => ['required', Rule::in(['day', 'night', 'all'])],
            'monthly_kwh' => ['required_if:consumption_mode,bill', 'nullable', 'numeric', 'gt:0', 'max:1000000'],
            'max_power_w' => ['required_if:consumption_mode,bill', 'nullable', 'numeric', 'gt:0', 'max:10000000'],
            'max_startup_factor' => ['nullable', 'numeric', 'gte:1', 'lte:12'],
            'night_share_pct' => ['nullable', 'numeric', 'between:0,100'],

            // Étape 3 — système
            'system_type' => ['required', Rule::in(['off_grid', 'hybrid', 'on_grid'])],
            'phase_type' => ['required', Rule::in(['single_phase', 'three_phase'])],
            'roof_area_m2' => ['nullable', 'numeric', 'gt:0'],
            'panel_id' => ['required', 'integer'],
            'battery_id' => ['nullable', 'integer'],
            'inverter_id' => ['nullable', 'integer'],
            'autonomy_days' => ['nullable', 'numeric', 'gt:0', 'lte:7'],
            'bus_voltage_v' => ['nullable', 'numeric', 'in:12,24,48,96,192,384,400'],
            'dod_pct' => ['nullable', 'numeric', 'between:20,95'],
            'coverage_target_pct' => ['nullable', 'numeric', 'between:10,200'],
            'panel_adjust' => ['nullable', 'integer', 'between:-500,500'],
            'battery_adjust' => ['nullable', 'integer', 'between:-100,100'],

            // Chiffrage
            'labor_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'transport_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'margin_pct' => ['nullable', 'numeric', 'between:0,100'],
            'tax_pct' => ['nullable', 'numeric', 'between:0,50'],

            // Rentabilité (facultatif)
            ...collect(FinancialAnalysisService::validationRules())
                ->only(['price_currency', 'grid_tariff_per_kwh', 'grid_availability_hours_per_day', 'has_generator', 'fuel_price_per_liter', 'generator_kwh_per_liter', 'annual_maintenance_cost_usd'])
                ->all(),
        ];
    }

    /** @return array<string, Collection<int, EquipmentItem>> */
    public function catalog(int $organizationId): array
    {
        $items = EquipmentItem::visibleToOrganization($organizationId)
            ->where('is_active', true)
            ->whereIn('category', ['pv_panel', 'battery', 'inverter'])
            ->orderBy('manufacturer')
            ->orderBy('model')
            ->get(['id', 'category', 'manufacturer', 'model', 'unit_price_usd', 'unit_label', 'specs_json']);

        return [
            'panels' => $items->where('category', 'pv_panel')->values(),
            'batteries' => $items->where('category', 'battery')->values(),
            'inverters' => $items->where('category', 'inverter')->values(),
        ];
    }

    /**
     * Calcul complet sans rien enregistrer.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function compute(array $data, int $organizationId): array
    {
        $catalog = $this->catalog($organizationId);
        $norm = $this->normData($organizationId);
        $notes = [];

        $panel = $catalog['panels']->firstWhere('id', (int) $data['panel_id']);
        if (! $panel) {
            throw ValidationException::withMessages(['panel_id' => 'Panneau introuvable dans votre catalogue.']);
        }
        $offGridLike = $data['system_type'] !== 'on_grid';

        // --- 1. Bilan énergétique ----------------------------------------------------------
        $appliances = $this->applianceInputs($data);
        $energy = $this->energyEngine->calculate(new EnergyBalanceInput(appliances: $appliances));
        $eo = $energy->outputs;
        $dailyWh = isset($eo['daily_energy_wh']) ? (float) $eo['daily_energy_wh'] : null;
        $demandW = isset($eo['active_demand_power_w']) ? (float) $eo['active_demand_power_w'] : null;
        $peakW = isset($eo['peak_startup_power_w']) ? (float) $eo['peak_startup_power_w'] : $demandW;

        // --- 2. Champ PV --------------------------------------------------------------------
        $ps = $panel->specs_json ?? [];
        $pv = $this->pvEngine->calculate(new PvSizingInput(
            dailyEnergyWh: $dailyWh,
            hspHoursPerDay: (float) $data['hsp_hours_per_day'],
            solarDataSource: $data['solar_data_source'] ?? 'Saisie terrain (mode rapide)',
            panelPowerWp: isset($ps['power_wp']) ? (float) $ps['power_wp'] : null,
            panelAreaM2: isset($ps['area_m2']) ? (float) $ps['area_m2'] : null,
            panelWeightKg: isset($ps['weight_kg']) ? (float) $ps['weight_kg'] : null,
            roofAreaM2: isset($data['roof_area_m2']) ? (float) $data['roof_area_m2'] : null,
            soilingLossPct: self::PV_LOSSES['soiling'],
            temperatureLossPct: self::PV_LOSSES['temperature'],
            mismatchLossPct: self::PV_LOSSES['mismatch'],
            dcCableLossPct: self::PV_LOSSES['dc_cable'],
            inverterEfficiencyPct: self::PV_LOSSES['inverter_eff'],
            batteryPathEfficiencyPct: $offGridLike ? 92.0 : 100.0,
            coverageTargetPct: (float) ($data['coverage_target_pct'] ?? 100.0),
            monthlyHsp: SiteSolar::monthlyFor((float) $data['hsp_hours_per_day'], $data['hsp_monthly'] ?? null),
        ));
        $requiredPanels = (int) ($pv->outputs['panel_count'] ?? 0);
        $panelAdjust = (int) ($data['panel_adjust'] ?? 0);
        $targetPanels = max(1, $requiredPanels + $panelAdjust);
        if ($panelAdjust !== 0) {
            $notes[] = sprintf('Nombre de panneaux ajusté manuellement de %+d (calcul : %d).', $panelAdjust, $requiredPanels);
        }

        // --- 3. Stockage ------------------------------------------------------------------
        $battery = null;
        $batteryResult = null;
        $busV = (float) ($data['bus_voltage_v'] ?? 48);
        if ($offGridLike) {
            $battery = ! empty($data['battery_id'])
                ? $catalog['batteries']->firstWhere('id', (int) $data['battery_id'])
                : $catalog['batteries']
                    ->filter(fn (EquipmentItem $b) => $this->batteryFitsBus($b, $busV))
                    // Fiche exploitable d'abord (capacité, et DoD si elle n'est pas saisie)
                    ->sortByDesc(fn (EquipmentItem $b) => ! empty($b->specs_json['capacity_ah'])
                        && (isset($data['dod_pct']) || isset($b->specs_json['max_dod_pct'])))
                    ->first();
            if (! $battery) {
                throw ValidationException::withMessages(['battery_id' => 'Aucune batterie compatible avec le bus '.$busV.' V dans votre catalogue.']);
            }
            $bs = $battery->specs_json ?? [];
            $dod = isset($data['dod_pct']) ? (float) $data['dod_pct'] : (isset($bs['max_dod_pct']) ? (float) $bs['max_dod_pct'] : null);
            if ($dod === null) {
                throw ValidationException::withMessages(['dod_pct' => 'Profondeur de décharge non renseignée sur la fiche batterie : saisissez-la.']);
            }
            $batteryEfficiency = $battery->batteryEfficiencyPct();
            if ($batteryEfficiency === null) {
                $notes[] = sprintf('Rendement non indiqué sur la fiche de la batterie : %d %% supposé.', self::DEFAULT_BATTERY_EFFICIENCY_PCT);
            }
            $batteryResult = $this->batteryEngine->calculate(new BatterySizingInput(
                dailyEnergyWh: $dailyWh,
                autonomyDays: (float) ($data['autonomy_days'] ?? 1.0),
                busVoltageV: $busV,
                dodPct: $dod,
                roundTripEfficiencyPct: $batteryEfficiency ?? self::DEFAULT_BATTERY_EFFICIENCY_PCT,
                inverterEfficiencyPct: 94.0,
                autonomyEnergyFraction: $data['system_type'] === 'hybrid' && isset($eo['night_share_pct'])
                    ? max(0.1, min(1.0, (float) $eo['night_share_pct'] / 100.0))
                    : 1.0,
                unitVoltageV: isset($bs['nominal_voltage_v']) ? (float) $bs['nominal_voltage_v'] : null,
                unitCapacityAh: isset($bs['capacity_ah']) ? (float) $bs['capacity_ah'] : null,
                unitMaxChargeCurrentA: isset($bs['max_charge_current_a']) ? (float) $bs['max_charge_current_a'] : null,
                unitMaxDischargeCurrentA: isset($bs['max_discharge_current_a']) ? (float) $bs['max_discharge_current_a'] : null,
                maxLoadPowerW: $demandW,
                installedPvPowerWp: isset($ps['power_wp']) ? $targetPanels * (float) $ps['power_wp'] : null,
                chemistry: $bs['chemistry'] ?? null,
                roundTripEfficiencyAssumed: $batteryEfficiency === null,
            ));
            if ($data['system_type'] === 'hybrid') {
                $notes[] = 'Hybride : les batteries couvrent la part nocturne de la consommation (le jour est assuré par le PV et le réseau/groupe).';
            }
        }
        $requiredModules = (int) ($batteryResult?->outputs['total_modules'] ?? 0);
        $batteryAdjust = (int) ($data['battery_adjust'] ?? 0);
        $modules = $battery ? $this->roundModulesToSeries(max(1, $requiredModules + $batteryAdjust), $battery, $busV) : 0;
        if ($battery && $batteryAdjust !== 0) {
            $notes[] = sprintf('Nombre de batteries ajusté manuellement de %+d (calcul : %d).', $batteryAdjust, $requiredModules);
        }

        // --- 4. Onduleur & calepinage -------------------------------------------------------
        [$inverter, $layout, $inverterIssues] = $this->selectInverter(
            $catalog['inverters'], $data, $panel, $targetPanels, $demandW, $peakW, $offGridLike ? $busV : null,
        );
        // Parc batterie : assez de branches en parallèle pour le courant de l'onduleur (BMS)
        $bms = null;
        if ($battery && $inverter) {
            $bs = $battery->specs_json ?? [];
            $is = $inverter->specs_json ?? [];
            $unitV = (float) ($bs['nominal_voltage_v'] ?? 0);
            $series = $unitV > 0 ? max(1, (int) round($busV / $unitV)) : 1;
            $unitDis = isset($bs['max_discharge_current_a']) ? (float) $bs['max_discharge_current_a'] : null;
            $invDis = isset($is['max_discharge_current_a']) ? (float) $is['max_discharge_current_a'] : null;
            if ($unitDis && $invDis) {
                $minModules = (int) ceil($invDis / $unitDis) * $series;
                if ($modules < $minModules) {
                    $notes[] = sprintf('Batteries portées de %d à %d : l\'onduleur peut appeler %s A en décharge, chaque batterie (BMS) en accepte %s A en continu.', $modules, $minModules, $this->num($invDis), $this->num($unitDis));
                    $modules = $minModules;
                }
            }
            $parallel = intdiv($modules, $series);
            $bms = [
                'bus_voltage_v' => $busV,
                'bms_max_charge_current_a' => isset($bs['max_charge_current_a']) ? $parallel * (float) $bs['max_charge_current_a'] : null,
                'bms_max_discharge_current_a' => $unitDis !== null ? $parallel * $unitDis : null,
            ];
        }

        $compat = null;
        if ($inverter && $layout) {
            $compat = $this->compatibilityEngine->evaluate($this->compatibilityInput($panel, $inverter, $layout, $data, $demandW, $peakW, $bms), $norm);
            if ($layout['total_panels'] !== $targetPanels) {
                $notes[] = sprintf('Champ arrondi à %d panneaux (%d chaîne(s) de %d) pour des chaînes égales sur %d MPPT.', $layout['total_panels'], $layout['strings_per_mppt'] * $layout['used_mppt_count'], $layout['panels_per_string'], $layout['used_mppt_count']);
            }
        }
        $finalPanels = $layout['total_panels'] ?? $targetPanels;

        // --- 5. Chiffrage -----------------------------------------------------------------
        $estimate = $this->estimate($data, $panel, $finalPanels, $battery, $modules, $inverter);

        return [
            'appliances' => $appliances,
            'energy' => $energy,
            'pv' => $pv,
            'battery_result' => $batteryResult,
            'compat' => $compat,
            'panel' => $panel,
            'battery' => $battery,
            'inverter' => $inverter,
            'layout' => $layout,
            'required_panels' => $requiredPanels,
            'final_panels' => $finalPanels,
            'required_modules' => $requiredModules,
            'modules' => $modules,
            'estimate' => $estimate,
            'notes' => $notes,
            'inverter_issues' => $inverterIssues,
            'norm' => $norm,
        ];
    }

    /**
     * Production des panneaux réellement posés (calepinage et ajustements compris).
     *
     * @param  array<string, mixed>  $c
     * @return array{annual_pv_production_kwh: ?float, monthly_pv_production_kwh: array<int, float>|null}
     */
    private function installedProduction(array $c): array
    {
        $out = $c['pv']->outputs;
        if (! isset($out['estimated_annual_production_kwh'], $out['panel_count']) || $out['panel_count'] <= 0) {
            return ['annual_pv_production_kwh' => null, 'monthly_pv_production_kwh' => null];
        }
        $ratio = $c['final_panels'] / (int) $out['panel_count'];

        return [
            'annual_pv_production_kwh' => (float) $out['estimated_annual_production_kwh'] * $ratio,
            'monthly_pv_production_kwh' => isset($out['monthly_production_kwh'])
                ? array_map(static fn (float|int $v): float => $v * $ratio, $out['monthly_production_kwh'])
                : null,
        ];
    }

    /** @param  array<string, mixed>  $c */
    private function batteryReplacementCost(array $c): ?float
    {
        return $c['battery']?->unit_price_usd !== null ? (float) $c['battery']->unit_price_usd * $c['modules'] : null;
    }

    /**
     * Résumé sérialisable pour l'étape 4 de l'assistant.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function preview(array $data, int $organizationId): array
    {
        $c = $this->compute($data, $organizationId);
        $panelWp = (float) ($c['panel']->specs_json['power_wp'] ?? 0);
        $bs = $c['battery']?->specs_json ?? [];
        $unitKwh = isset($bs['energy_kwh']) ? (float) $bs['energy_kwh'] : ((float) ($bs['nominal_voltage_v'] ?? 0) * (float) ($bs['capacity_ah'] ?? 0)) / 1000.0;

        $financial = null;
        if ($this->hasFinancialInputs($data)) {
            $financial = $this->financial->preview($this->financialParams($data), [
                'daily_consumption_wh' => $c['energy']->outputs['daily_energy_wh'] ?? null,
                ...$this->installedProduction($c),
                'solar_coverage_pct' => 100.0,
                'investment_cost_usd' => $c['estimate']['total_ttc_usd'] > 0 ? $c['estimate']['total_ttc_usd'] : null,
                'inverter_replacement_cost_usd' => $c['inverter']?->unit_price_usd !== null ? (float) $c['inverter']->unit_price_usd : null,
                'battery_replacement_cost_usd' => $this->batteryReplacementCost($c),
                'grid_availability_hours_per_day' => $data['system_type'] === 'off_grid' ? 0.0 : 24.0,
                'exchange_rate_usd_cdf' => $this->quotations->latestUsdCdfRate($organizationId),
            ]);
        }

        $issues = [];
        foreach (['energy' => 'Bilan', 'pv' => 'PV', 'battery_result' => 'Batteries', 'compat' => 'Compatibilité'] as $key => $label) {
            $r = $c[$key];
            if (! $r) {
                continue;
            }
            foreach ([...$r->errors, ...$r->missingData] as $i) {
                $issues[] = ['severity' => 'error', 'module' => $label, 'message' => $i['message'] ?? (string) ($i['code'] ?? '')];
            }
            foreach ($r->warnings as $i) {
                $issues[] = ['severity' => 'warning', 'module' => $label, 'message' => $i['message'] ?? (string) ($i['code'] ?? '')];
            }
        }
        foreach ($c['inverter_issues'] as $m) {
            $issues[] = ['severity' => 'error', 'module' => 'Onduleur', 'message' => $m];
        }

        $standards = [];
        foreach (['energy', 'pv', 'battery_result', 'compat'] as $key) {
            if ($c[$key]) {
                $standards[] = ['calculation' => StandardsLibrary::label($c[$key]->moduleType), 'standards' => StandardsLibrary::forModule($c[$key]->moduleType)];
            }
        }

        return [
            'standards' => $standards,
            'energy' => [
                'daily_energy_kwh' => isset($c['energy']->outputs['daily_energy_wh']) ? round((float) $c['energy']->outputs['daily_energy_wh'] / 1000, 2) : null,
                'demand_power_w' => $c['energy']->outputs['active_demand_power_w'] ?? null,
                'peak_startup_power_w' => $c['energy']->outputs['peak_startup_power_w'] ?? null,
                'night_share_pct' => $c['energy']->outputs['night_share_pct'] ?? null,
            ],
            'pv' => [
                'panel' => $c['panel']->manufacturer.' '.$c['panel']->model,
                'panel_wp' => $panelWp,
                'required_panels' => $c['required_panels'],
                'panels' => $c['final_panels'],
                'installed_kwp' => round($c['final_panels'] * $panelWp / 1000, 2),
                'required_kwp' => isset($c['pv']->outputs['required_pv_wp']) ? round((float) $c['pv']->outputs['required_pv_wp'] / 1000, 2) : null,
                'annual_production_kwh' => $this->installedProduction($c)['annual_pv_production_kwh'],
                'roof_area_m2' => $c['pv']->outputs['required_area_m2'] ?? null,
            ],
            'battery' => $c['battery'] ? [
                'model' => $c['battery']->manufacturer.' '.$c['battery']->model,
                'required_modules' => $c['required_modules'],
                'modules' => $c['modules'],
                'installed_kwh' => round($c['modules'] * $unitKwh, 2),
                'required_kwh' => $c['battery_result']?->outputs['gross_energy_required_kwh'] ?? null,
                'bus_voltage_v' => (float) ($data['bus_voltage_v'] ?? 48),
            ] : null,
            'inverter' => $c['inverter'] ? [
                'id' => $c['inverter']->id,
                'model' => $c['inverter']->manufacturer.' '.$c['inverter']->model,
                'rated_power_w' => $c['inverter']->specs_json['rated_power_w'] ?? null,
                'surge_power_w' => $c['inverter']->specs_json['surge_power_w'] ?? null,
                'layout' => $c['layout'],
                'compatibility_status' => $c['compat']?->status,
            ] : null,
            'estimate' => $c['estimate'],
            'financial' => $financial && $financial->outputs !== [] ? $financial->outputs : null,
            'financial_status' => $financial?->status,
            'notes' => $c['notes'],
            'issues' => $issues,
        ];
    }

    /**
     * Crée client, projet, bâtiment, appareils, études versionnées, devis (et rentabilité).
     *
     * @param  array<string, mixed>  $data
     */
    public function store(array $data, User $actor): Quotation
    {
        $orgId = (int) $actor->organization_id;
        $c = $this->compute($data, $orgId);

        if (! $c['inverter'] || ! $c['layout']) {
            throw ValidationException::withMessages(['inverter_id' => 'Aucun onduleur du catalogue ne convient : ajoutez un modèle adapté ou passez par l\'étude détaillée.']);
        }

        return DB::transaction(function () use ($data, $actor, $orgId, $c): Quotation {
            $client = ! empty($data['client_id'])
                ? Client::where('organization_id', $orgId)->findOrFail($data['client_id'])
                : Client::create([
                    'organization_id' => $orgId,
                    'type' => $data['usage_type'] === 'residential' ? 'individual' : 'company',
                    'name' => $data['client_name'],
                    'phone' => $data['client_phone'] ?? null,
                    'city' => $data['city'],
                    'country' => $data['country'],
                    'created_by' => $actor->id,
                ]);

            $org = Organization::find($orgId);
            $data['project_name'] = trim((string) ($data['project_name'] ?? '')) !== ''
                ? $data['project_name']
                : $client->name.' — '.$data['city'];
            $project = $this->projects->create([
                'client_id' => $client->id,
                'norm_profile_id' => $org?->default_norm_profile_id,
                'name' => $data['project_name'],
                'description' => 'Projet créé avec le dimensionnement rapide (4 étapes).',
                'status' => 'quoted',
                'country' => $data['country'],
                'city' => $data['city'],
                ...SiteSolar::fromWorstMonth(
                    (float) $data['hsp_hours_per_day'],
                    $data['hsp_monthly'] ?? null,
                    $data['solar_data_source'] ?? 'Saisie terrain (mode rapide)',
                ),
                'site_temp_min_c' => (float) $data['site_temp_min_c'],
                'site_temp_max_c' => (float) $data['site_temp_max_c'],
            ], $actor);

            $building = Building::create([
                'project_id' => $project->id,
                'code' => 'BAT-01',
                'name' => 'Site principal',
                'usage_type' => $data['usage_type'],
                'system_type' => $data['system_type'],
                'phase_type' => $data['phase_type'],
                'nominal_voltage_v' => $data['phase_type'] === 'three_phase' ? 400 : 230,
                'frequency_hz' => 50,
                'earthing_system' => 'TT',
                'roof_area_m2' => $data['roof_area_m2'] ?? null,
            ]);

            /** @var ApplianceInput $a */
            foreach ($c['appliances'] as $a) {
                $building->appliances()->create([
                    'name' => $a->name,
                    'category' => $a->category,
                    'load_type' => $a->loadType,
                    'rated_power_w' => $a->ratedPowerW,
                    'power_factor' => $a->powerFactor,
                    'startup_factor' => $a->startupFactor,
                    'quantity' => $a->quantity,
                    'daily_hours' => $a->dailyHours,
                    'utilization_factor' => $a->utilizationFactor,
                    'simultaneity_factor' => $a->simultaneityFactor,
                    'priority' => $a->priority,
                    'hourly_profile_json' => $a->hourlyProfile,
                ]);
            }

            $norm = $this->runner->resolveNormProfileData($building->load('project.normProfile'));
            $energyRun = $this->runner->persistRun($building, $c['energy'], $actor, $norm);
            $pvRun = $this->runner->persistRun($building, $c['pv'], $actor, $norm, [
                'energy_balance_run_id' => $energyRun->id,
                'panel_equipment_id' => $c['panel']->id,
            ]);
            $batteryRun = null;
            if ($c['battery_result']) {
                $batteryRun = $this->runner->persistRun($building, $c['battery_result'], $actor, $norm, [
                    'energy_balance_run_id' => $energyRun->id,
                    'pv_sizing_run_id' => $pvRun->id,
                    'battery_equipment_id' => $c['battery']->id,
                ]);
            }
            if ($c['compat']) {
                $this->runner->persistRun($building, $c['compat'], $actor, $norm, [
                    'panel_equipment_id' => $c['panel']->id,
                    'inverter_equipment_id' => $c['inverter']->id,
                    'energy_balance_run_id' => $energyRun->id,
                    'battery_sizing_run_id' => $batteryRun?->id,
                ]);
            }

            $quotation = $this->quotations->create($project->load('buildings'), [
                'title' => 'Installation solaire — '.$data['project_name'],
                'display_currency' => 'USD',
                'labor_cost_usd' => (float) ($data['labor_cost_usd'] ?? 0),
                'transport_cost_usd' => (float) ($data['transport_cost_usd'] ?? 0),
                'margin_pct' => (float) ($data['margin_pct'] ?? 0),
                'tax_pct' => (float) ($data['tax_pct'] ?? 16),
            ], $actor, true);

            // Aligner les quantités du devis sur le calepinage et les ajustements validés
            $changed = false;
            foreach ($quotation->items()->with('equipmentItem')->get() as $item) {
                $target = match ($item->equipmentItem?->category) {
                    'pv_panel' => $c['final_panels'],
                    'battery' => $c['modules'],
                    default => null,
                };
                if ($target !== null && (int) $item->quantity !== $target && $target > 0) {
                    $item->update(['quantity' => $target, 'line_total_usd' => round($target * (float) $item->unit_price_usd, 2)]);
                    $changed = true;
                }
            }
            if ($changed) {
                $quotation = $this->quotations->recalculateTotals($quotation);
            }

            if ($this->hasFinancialInputs($data)) {
                $this->financial->run($building, $this->financialParams($data), $actor, [
                    // Matériel réellement posé, comme dans l'aperçu et le devis.
                    ...$this->installedProduction($c),
                    'battery_replacement_cost_usd' => $this->batteryReplacementCost($c),
                ]);
            }

            return $quotation;
        });
    }

    // ---------------------------------------------------------------------------------------

    /**
     * @param  array<string, mixed>  $data
     * @return array<int, ApplianceInput>
     */
    private function applianceInputs(array $data): array
    {
        $dayProfile = array_map(static fn (int $h): float => $h >= 7 && $h < 18 ? 1.0 : 0.0, range(0, 23));
        $nightProfile = array_map(static fn (float $v): float => 1.0 - $v, $dayProfile);

        if ($data['consumption_mode'] === 'bill') {
            $dailyWh = (float) $data['monthly_kwh'] * 1000.0 / 30.4375;
            $maxW = (float) $data['max_power_w'];
            $hours = min(24.0, $dailyWh / $maxW);
            $nightShare = isset($data['night_share_pct']) ? (float) $data['night_share_pct'] / 100.0 : null;
            $profile = $nightShare === null ? null : array_map(
                static fn (float $d): float => $d > 0 ? (1.0 - $nightShare) / 11.0 : $nightShare / 13.0,
                $dayProfile
            );

            return [new ApplianceInput(
                name: 'Consommation relevée sur facture',
                category: 'other',
                loadType: 'AC',
                ratedPowerW: $maxW,
                powerFactor: 0.9,
                startupFactor: (float) ($data['max_startup_factor'] ?? 1.0),
                quantity: 1,
                dailyHours: $hours,
                priority: 'normal',
                hourlyProfile: $profile,
            )];
        }

        return array_map(static fn (array $a): ApplianceInput => new ApplianceInput(
            name: $a['name'],
            category: $a['category'],
            loadType: 'AC',
            ratedPowerW: (float) $a['rated_power_w'],
            powerFactor: (float) ($a['power_factor'] ?? 0.9),
            startupFactor: (float) $a['startup_factor'],
            quantity: (int) $a['quantity'],
            dailyHours: (float) $a['daily_hours'],
            utilizationFactor: (float) $a['utilization_factor'],
            simultaneityFactor: 1.0,
            priority: 'normal',
            hourlyProfile: match ($a['period']) {
                'day' => $dayProfile,
                'night' => $nightProfile,
                default => null,
            },
        ), array_values($data['appliances'] ?? []));
    }

    private function batteryFitsBus(EquipmentItem $battery, float $busV): bool
    {
        $v = (float) ($battery->specs_json['nominal_voltage_v'] ?? 0);

        return BatterySizingEngine::seriesCount($busV, $v) !== null;
    }

    private function roundModulesToSeries(int $modules, EquipmentItem $battery, float $busV): int
    {
        $v = (float) ($battery->specs_json['nominal_voltage_v'] ?? 0);
        $series = $v > 0 ? max(1, (int) round($busV / $v)) : 1;

        return (int) (ceil($modules / $series) * $series);
    }

    /**
     * Choisit l'onduleur le moins cher qui couvre puissance, pointe, tension batterie et calepinage.
     *
     * @param  Collection<int, EquipmentItem>  $inverters
     * @param  array<string, mixed>  $data
     * @return array{0: ?EquipmentItem, 1: ?array<string, int>, 2: array<int, string>}
     */
    private function selectInverter(Collection $inverters, array $data, EquipmentItem $panel, int $panels, ?float $demandW, ?float $peakW, ?float $busV): array
    {
        $issues = [];
        $pool = ! empty($data['inverter_id'])
            ? $inverters->where('id', (int) $data['inverter_id'])
            : $inverters->filter(fn (EquipmentItem $i) => ($i->specs_json['phase_type'] ?? null) === $data['phase_type']);

        $candidates = [];
        foreach ($pool as $inv) {
            $s = $inv->specs_json ?? [];
            if ($busV !== null && isset($s['battery_voltage_v']) && abs((float) $s['battery_voltage_v'] - $busV) > 0.01) {
                continue;
            }
            $layout = $this->stringLayout($panel, $inv, $panels, (float) $data['site_temp_min_c'], (float) $data['site_temp_max_c']);
            $ratedOk = $demandW === null || (float) ($s['rated_power_w'] ?? 0) >= $demandW;
            $surgeOk = $peakW === null || ! isset($s['surge_power_w']) || (float) $s['surge_power_w'] >= $peakW;
            $candidates[] = [
                'item' => $inv,
                'layout' => $layout,
                'ok' => $layout !== null && $ratedOk && $surgeOk,
                'price' => $inv->unit_price_usd !== null ? (float) $inv->unit_price_usd : PHP_FLOAT_MAX,
                'rated' => (float) ($s['rated_power_w'] ?? 0),
            ];
        }

        $ok = array_values(array_filter($candidates, static fn ($c) => $c['ok']));
        usort($ok, static fn ($a, $b) => [$a['price'], $a['rated']] <=> [$b['price'], $b['rated']]);
        if ($ok !== []) {
            return [$ok[0]['item'], $ok[0]['layout'], []];
        }

        if ($candidates === []) {
            return [null, null, [sprintf('Aucun onduleur %s%s dans le catalogue.', $data['phase_type'] === 'three_phase' ? 'triphasé' : 'monophasé', $busV !== null ? ' en '.$busV.' V batterie' : '')]];
        }

        // Meilleur effort : le plus puissant avec un calepinage possible, sinon le plus puissant
        usort($candidates, static fn ($a, $b) => [$b['layout'] !== null, $b['rated']] <=> [$a['layout'] !== null, $a['rated']]);
        $best = $candidates[0];
        $s = $best['item']->specs_json ?? [];
        if ($demandW !== null && $best['rated'] < $demandW) {
            $issues[] = sprintf('Onduleur le plus puissant du catalogue (%s W) < demande simultanée (%s W) : prévoir plusieurs onduleurs en parallèle ou réduire les charges simultanées.', number_format($best['rated'], 0, ',', ' '), number_format($demandW, 0, ',', ' '));
        }
        if ($peakW !== null && isset($s['surge_power_w']) && (float) $s['surge_power_w'] < $peakW) {
            $issues[] = sprintf('Pointe de démarrage %s W > crête onduleur %s W : décaler les démarrages des moteurs ou choisir un onduleur plus robuste.', number_format($peakW, 0, ',', ' '), number_format((float) $s['surge_power_w'], 0, ',', ' '));
        }
        if ($best['layout'] === null) {
            $issues[] = $this->layoutFailureReason($panel, $best['item']);
        }

        return [$best['item'], $best['layout'], $issues];
    }

    /** Données de fiche indispensables au calcul du câblage (chaînes / MPPT). */
    private const LAYOUT_PANEL_SPECS = ['voc_v' => 'Voc', 'vmpp_v' => 'Vmpp', 'isc_a' => 'Isc', 'impp_a' => 'Impp'];

    private const LAYOUT_INVERTER_SPECS = ['max_dc_voltage_v' => 'tension DC max.', 'mppt_min_v' => 'tension MPPT min.', 'mppt_max_v' => 'tension MPPT max.', 'mppt_trackers' => 'nombre de MPPT'];

    /**
     * Explique pourquoi le câblage est impossible : fiche incomplète (aucune valeur n'est supposée)
     * ou plage MPPT réellement incompatible.
     */
    private function layoutFailureReason(EquipmentItem $panel, EquipmentItem $inverter): string
    {
        $missing = static fn (EquipmentItem $item, array $keys): array => array_values(array_map(
            static fn (string $k) => $keys[$k],
            array_filter(array_keys($keys), static fn (string $k) => empty(($item->specs_json ?? [])[$k])),
        ));
        $parts = [];
        if ($p = $missing($panel, self::LAYOUT_PANEL_SPECS)) {
            $parts[] = sprintf('la fiche du panneau « %s %s » ne donne pas %s', $panel->manufacturer, $panel->model, implode(', ', $p));
        }
        if ($i = $missing($inverter, self::LAYOUT_INVERTER_SPECS)) {
            $parts[] = sprintf('la fiche de l’onduleur « %s %s » ne donne pas %s', $inverter->manufacturer, $inverter->model, implode(', ', $i));
        }
        if ($parts !== []) {
            return 'Câblage impossible à vérifier : '.implode(' ; ', $parts).'. Complétez ces valeurs depuis la fiche technique du fabricant dans le Catalogue (bouton Modifier), ou choisissez un modèle dont la fiche est complète.';
        }

        return 'Le champ PV ne peut pas être câblé sur cet onduleur (tension ou courant MPPT hors plage) : réduire le nombre de panneaux ou choisir un autre modèle.';
    }

    /**
     * Calepinage : chaînes égales, tension dans la plage MPPT corrigée en température,
     * courant par MPPT ≤ limites constructeur.
     *
     * @return array{panels_per_string: int, strings_per_mppt: int, used_mppt_count: int, total_panels: int}|null
     */
    private function stringLayout(EquipmentItem $panel, EquipmentItem $inverter, int $panels, float $tMin, float $tMax): ?array
    {
        $p = $panel->specs_json ?? [];
        $i = $inverter->specs_json ?? [];
        foreach (['voc_v', 'vmpp_v', 'impp_a', 'isc_a'] as $k) {
            if (empty($p[$k])) {
                return null;
            }
        }
        foreach (['max_dc_voltage_v', 'mppt_min_v', 'mppt_max_v', 'mppt_trackers'] as $k) {
            if (empty($i[$k])) {
                return null;
            }
        }

        $cVoc = (float) ($p['temp_coeff_voc_pct'] ?? 0) / 100.0;
        $cVmpp = (float) ($p['temp_coeff_vmpp_pct'] ?? ($p['temp_coeff_voc_pct'] ?? 0)) / 100.0;
        $noct = (float) ($p['noct_c'] ?? 45.0);
        $tCellMax = $tMax + ($noct - 20.0) / 800.0 * 1000.0;

        $vocCold = (float) $p['voc_v'] * (1.0 + $cVoc * ($tMin - 25.0));
        $vmppCold = (float) $p['vmpp_v'] * (1.0 + $cVmpp * ($tMin - 25.0));
        $vmppHot = (float) $p['vmpp_v'] * (1.0 + $cVmpp * ($tCellMax - 25.0));

        $nsMax = (int) floor(min((float) $i['max_dc_voltage_v'] / $vocCold, (float) $i['mppt_max_v'] / $vmppCold));
        $nsMin = (int) ceil((float) $i['mppt_min_v'] / $vmppHot);
        if ($nsMax < 1 || $nsMin > $nsMax) {
            return null;
        }

        $perMpptMax = PHP_INT_MAX;
        if (! empty($i['mppt_max_current_a'])) {
            $perMpptMax = min($perMpptMax, (int) floor((float) $i['mppt_max_current_a'] / (float) $p['impp_a']));
        }
        if (! empty($i['mppt_max_isc_a'])) {
            $perMpptMax = min($perMpptMax, (int) floor((float) $i['mppt_max_isc_a'] / ((float) $p['isc_a'] * 1.25)));
        }
        $perMpptMax = max(1, $perMpptMax);
        $trackers = (int) $i['mppt_trackers'];
        $maxPvW = isset($i['max_pv_power_w']) ? (float) $i['max_pv_power_w'] : null;
        $wp = (float) ($p['power_wp'] ?? 0);

        $best = null;
        for ($ns = $nsMax; $ns >= max(1, $nsMin); $ns--) {
            $strings = (int) ceil($panels / $ns);
            $used = min($trackers, $strings);
            $spm = (int) ceil($strings / $used);
            if ($spm > $perMpptMax) {
                continue;
            }
            $total = $ns * $spm * $used;
            if ($maxPvW !== null && $wp > 0 && $total * $wp > $maxPvW) {
                continue;
            }
            if ($best === null || $total < $best['total_panels']) {
                $best = ['panels_per_string' => $ns, 'strings_per_mppt' => $spm, 'used_mppt_count' => $used, 'total_panels' => $total];
            }
        }

        return $best;
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array<string, float|null>|null  $bms  parc batterie réellement chiffré
     */
    private function compatibilityInput(EquipmentItem $panel, EquipmentItem $inverter, array $layout, array $data, ?float $demandW, ?float $peakW, ?array $bms): CompatibilityInput
    {
        $p = $panel->specs_json ?? [];
        $i = $inverter->specs_json ?? [];
        $f = static fn (array $s, string $k): ?float => isset($s[$k]) ? (float) $s[$k] : null;
        $bo = $bms ?? [];

        return new CompatibilityInput(
            panelWp: $f($p, 'power_wp'),
            panelVocV: $f($p, 'voc_v'),
            panelVmppV: $f($p, 'vmpp_v'),
            panelIscA: $f($p, 'isc_a'),
            panelImppA: $f($p, 'impp_a'),
            panelTempCoeffVocPctPerC: $f($p, 'temp_coeff_voc_pct'),
            panelTempCoeffVmppPctPerC: $f($p, 'temp_coeff_vmpp_pct'),
            panelNoctC: $f($p, 'noct_c'),
            panelMaxSeriesFuseA: $f($p, 'max_series_fuse_a'),
            panelsPerString: $layout['panels_per_string'],
            stringsPerMppt: $layout['strings_per_mppt'],
            usedMpptCount: $layout['used_mppt_count'],
            siteTempMinC: (float) $data['site_temp_min_c'],
            siteTempMaxC: (float) $data['site_temp_max_c'],
            inverterRatedAcW: $f($i, 'rated_power_w'),
            inverterSurgeW: $f($i, 'surge_power_w'),
            inverterPhaseType: $i['phase_type'] ?? null,
            inverterMaxPvPowerW: $f($i, 'max_pv_power_w'),
            inverterMaxDcVoltageV: $f($i, 'max_dc_voltage_v'),
            inverterMpptMinV: $f($i, 'mppt_min_v'),
            inverterMpptMaxV: $f($i, 'mppt_max_v'),
            inverterMpptMaxCurrentA: $f($i, 'mppt_max_current_a'),
            inverterMpptMaxIscA: $f($i, 'mppt_max_isc_a'),
            inverterMpptTrackers: isset($i['mppt_trackers']) ? (int) $i['mppt_trackers'] : null,
            inverterBatteryVoltageV: $f($i, 'battery_voltage_v'),
            inverterMaxChargeCurrentA: $f($i, 'max_charge_current_a'),
            inverterMaxDischargeCurrentA: $f($i, 'max_discharge_current_a'),
            buildingPhaseType: $data['phase_type'],
            buildingDemandPowerW: $demandW,
            buildingPeakPowerW: $peakW,
            batteryBusVoltageV: isset($bo['bus_voltage_v']) ? (float) $bo['bus_voltage_v'] : null,
            batteryBmsMaxChargeA: isset($bo['bms_max_charge_current_a']) ? (float) $bo['bms_max_charge_current_a'] : null,
            batteryBmsMaxDischargeA: isset($bo['bms_max_discharge_current_a']) ? (float) $bo['bms_max_discharge_current_a'] : null,
        );
    }

    /**
     * Même formule que QuotationService::recalculateTotals.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function estimate(array $data, EquipmentItem $panel, int $panels, ?EquipmentItem $battery, int $modules, ?EquipmentItem $inverter): array
    {
        $lines = [];
        $missing = [];
        $add = function (?EquipmentItem $item, int $qty, string $label) use (&$lines, &$missing): void {
            if (! $item || $qty <= 0) {
                return;
            }
            if ($item->unit_price_usd === null) {
                $missing[] = $label;
            }
            $lines[] = ['label' => $label, 'model' => $item->manufacturer.' '.$item->model, 'quantity' => $qty, 'unit_price_usd' => (float) ($item->unit_price_usd ?? 0), 'total_usd' => round($qty * (float) ($item->unit_price_usd ?? 0), 2)];
        };
        $add($panel, $panels, 'Panneaux PV');
        $add($battery, $modules, 'Batteries');
        $add($inverter, $inverter ? 1 : 0, 'Onduleur');

        $equipment = array_sum(array_column($lines, 'total_usd'));
        $labor = (float) ($data['labor_cost_usd'] ?? 0);
        $transport = (float) ($data['transport_cost_usd'] ?? 0);
        $margin = (float) ($data['margin_pct'] ?? 0);
        $tax = (float) ($data['tax_pct'] ?? 16);
        $ht = round(($equipment + $labor + $transport) * (1 + $margin / 100), 2);
        $taxAmount = round($ht * $tax / 100, 2);

        return [
            'lines' => $lines,
            'equipment_usd' => round($equipment, 2),
            'labor_usd' => $labor,
            'transport_usd' => $transport,
            'total_ht_usd' => $ht,
            'tax_usd' => $taxAmount,
            'total_ttc_usd' => round($ht + $taxAmount, 2),
            'missing_prices' => $missing,
        ];
    }

    /** @param array<string, mixed> $data */
    private function hasFinancialInputs(array $data): bool
    {
        return ! empty($data['grid_tariff_per_kwh']) || ! empty($data['has_generator']);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function financialParams(array $data): array
    {
        return array_filter([
            'price_currency' => $data['price_currency'] ?? 'USD',
            'grid_tariff_per_kwh' => $data['grid_tariff_per_kwh'] ?? null,
            'grid_availability_hours_per_day' => $data['grid_availability_hours_per_day'] ?? null,
            'has_generator' => (bool) ($data['has_generator'] ?? false),
            'fuel_price_per_liter' => $data['fuel_price_per_liter'] ?? null,
            'generator_kwh_per_liter' => $data['generator_kwh_per_liter'] ?? null,
            'annual_maintenance_cost_usd' => $data['annual_maintenance_cost_usd'] ?? null,
        ], static fn ($v) => $v !== null && $v !== '');
    }

    private function num(float $v): string
    {
        return number_format($v, 0, ',', ' ');
    }

    private function normData(int $organizationId): NormProfileData
    {
        $org = Organization::find($organizationId);
        $profile = ($org?->default_norm_profile_id ? NormProfile::find($org->default_norm_profile_id) : null)
            ?? NormProfile::where('is_system', true)->first();

        return $this->runner->toNormProfileData($profile);
    }
}
