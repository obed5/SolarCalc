<?php

declare(strict_types=1);

namespace App\Domains\SolarSizing\Services;

use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationService;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Engine\Finance\DTO\FinancialAnalysisInput;
use App\Engine\Finance\FinancialAnalysisEngine;
use App\Engine\Support\EngineResult;
use App\Models\User;

/**
 * Point d'entrée unique de la rentabilité : l'étude solaire, le devis et le mode rapide
 * passent tous par ce service, donc par la même méthode de calcul.
 */
class FinancialAnalysisService
{
    public function __construct(
        private readonly FinancialAnalysisEngine $engine,
        private readonly StudyRunnerService $runner,
        private readonly QuotationService $quotations,
    ) {}

    public function referenceQuotation(Building $building): ?Quotation
    {
        return Quotation::where('project_id', $building->project_id)
            ->whereNotIn('status', ['rejected', 'expired'])
            ->orderByRaw("CASE status WHEN 'approved' THEN 0 WHEN 'sent' THEN 1 ELSE 2 END")
            ->latest('updated_at')
            ->first();
    }

    /**
     * Valeurs proposées par défaut, déduites des études et du devis du projet.
     *
     * @return array<string, mixed>
     */
    public function defaults(Building $building): array
    {
        $energyRun = $this->runner->latestRun($building, 'energy_balance');
        $pvRun = $this->runner->latestRun($building, 'pv_sizing');
        $batteryRun = $this->runner->latestRun($building, 'battery_sizing');
        $compatRun = $this->runner->latestRun($building, 'compatibility');
        $quotation = $this->referenceQuotation($building);

        $pvCoverage = isset($pvRun?->outputs_json['coverage_pct']) ? (float) $pvRun->outputs_json['coverage_pct'] : null;
        // coverage_pct décrit le mois le plus faible ; la rentabilité porte sur l'année entière.
        if (isset($pvRun?->outputs_json['monthly_production_kwh'], $pvRun->inputs_json['daily_energy_wh']) && $pvRun->inputs_json['daily_energy_wh'] > 0) {
            $pvCoverage = (float) $pvRun->outputs_json['estimated_annual_production_kwh'] / ((float) $pvRun->inputs_json['daily_energy_wh'] * 0.365) * 100.0;
        }
        $coverage = $building->system_type === 'on_grid' && $pvCoverage !== null
            ? max(1.0, min(100.0, $pvCoverage))
            : 100.0;

        $inverterCost = null;
        if (! empty($compatRun?->parent_run_ids_json['inverter_equipment_id'])) {
            $price = EquipmentItem::find($compatRun->parent_run_ids_json['inverter_equipment_id'])?->unit_price_usd;
            $inverterCost = $price !== null ? (float) $price : null;
        }

        $batteryCost = null;
        if (! empty($batteryRun?->parent_run_ids_json['battery_equipment_id']) && ! empty($batteryRun->outputs_json['total_modules'])) {
            $price = EquipmentItem::find($batteryRun->parent_run_ids_json['battery_equipment_id'])?->unit_price_usd;
            $batteryCost = $price !== null ? (float) $price * (int) $batteryRun->outputs_json['total_modules'] : null;
        }

        return [
            'daily_consumption_wh' => isset($energyRun?->outputs_json['daily_energy_wh']) ? (float) $energyRun->outputs_json['daily_energy_wh'] : null,
            'annual_pv_production_kwh' => isset($pvRun?->outputs_json['estimated_annual_production_kwh']) ? (float) $pvRun->outputs_json['estimated_annual_production_kwh'] : null,
            'monthly_pv_production_kwh' => $pvRun?->outputs_json['monthly_production_kwh'] ?? null,
            'solar_coverage_pct' => $coverage,
            'investment_cost_usd' => $quotation ? (float) $quotation->total_ttc_usd : null,
            'quotation_reference' => $quotation?->reference,
            'inverter_replacement_cost_usd' => $inverterCost,
            'battery_replacement_cost_usd' => $building->system_type === 'on_grid' ? null : $batteryCost,
            'grid_availability_hours_per_day' => $building->system_type === 'off_grid' ? 0.0 : 24.0,
            // Même taux que le devis de référence (figé) pour que l'investissement et les prix CDF restent cohérents
            'exchange_rate_usd_cdf' => $quotation
                ? (float) $quotation->exchange_rate_usd_cdf
                : $this->quotations->latestUsdCdfRate((int) $building->project->organization_id),
        ];
    }

    /**
     * Construit l'entrée du moteur à partir des paramètres saisis (prix en USD ou CDF).
     *
     * @param  array<string, mixed>  $params
     * @param  array<string, mixed>  $defaults
     */
    public function buildInput(array $params, array $defaults): FinancialAnalysisInput
    {
        $rate = (float) ($defaults['exchange_rate_usd_cdf'] ?? 0) ?: 1.0;
        $toUsd = static function (mixed $value, string $currency) use ($rate): ?float {
            if ($value === null || $value === '') {
                return null;
            }

            return $currency === 'CDF' ? (float) $value / $rate : (float) $value;
        };
        $priceCurrency = ($params['price_currency'] ?? 'USD') === 'CDF' ? 'CDF' : 'USD';
        $pick = static fn (string $key) => array_key_exists($key, $params) && $params[$key] !== null && $params[$key] !== ''
            ? $params[$key]
            : ($defaults[$key] ?? null);

        $hasGenerator = (bool) ($params['has_generator'] ?? false);

        return new FinancialAnalysisInput(
            dailyConsumptionWh: $pick('daily_consumption_wh') !== null ? (float) $pick('daily_consumption_wh') : null,
            investmentCost: $pick('investment_cost_usd') !== null ? (float) $pick('investment_cost_usd') : null,
            currency: 'USD',
            solarCoveragePct: (float) ($pick('solar_coverage_pct') ?? 100.0),
            annualPvProductionKwh: $pick('annual_pv_production_kwh') !== null ? (float) $pick('annual_pv_production_kwh') : null,
            // Une production annuelle saisie à la main n'est plus décrite par les 12 valeurs calculées.
            monthlyPvProductionKwh: empty($params['annual_pv_production_kwh']) ? ($defaults['monthly_pv_production_kwh'] ?? null) : null,
            gridTariffPerKwh: $toUsd($params['grid_tariff_per_kwh'] ?? null, $priceCurrency),
            gridAvailabilityHoursPerDay: (float) ($pick('grid_availability_hours_per_day') ?? 24.0),
            hasGenerator: $hasGenerator,
            fuelPricePerLiter: $hasGenerator ? $toUsd($params['fuel_price_per_liter'] ?? null, $priceCurrency) : null,
            generatorKwhPerLiter: (float) ($params['generator_kwh_per_liter'] ?? 3.0),
            annualMaintenanceCost: (float) ($params['annual_maintenance_cost_usd'] ?? 0.0),
            energyPriceEscalationPct: (float) ($params['energy_price_escalation_pct'] ?? 5.0),
            maintenanceEscalationPct: (float) ($params['maintenance_escalation_pct'] ?? 3.0),
            discountRatePct: (float) ($params['discount_rate_pct'] ?? 10.0),
            analysisYears: (int) ($params['analysis_years'] ?? 25),
            panelDegradationPctPerYear: (float) ($params['panel_degradation_pct_per_year'] ?? 0.5),
            inverterReplacementCost: $pick('inverter_replacement_cost_usd') !== null ? (float) $pick('inverter_replacement_cost_usd') : null,
            inverterLifetimeYears: (int) ($params['inverter_lifetime_years'] ?? 10),
            batteryReplacementCost: $pick('battery_replacement_cost_usd') !== null ? (float) $pick('battery_replacement_cost_usd') : null,
            batteryLifetimeYears: (int) ($params['battery_lifetime_years'] ?? 10),
            gridEmissionKgPerKwh: isset($params['grid_emission_kg_per_kwh']) && $params['grid_emission_kg_per_kwh'] !== '' ? (float) $params['grid_emission_kg_per_kwh'] : null,
        );
    }

    /** @param array<string, mixed> $params */
    public function preview(array $params, array $defaults): EngineResult
    {
        return $this->engine->calculate($this->buildInput($params, $defaults));
    }

    /**
     * @param  array<string, mixed>  $params
     * @param  array<string, mixed>  $overrides  valeurs par défaut mieux connues de l'appelant
     */
    public function run(Building $building, array $params, User $actor, array $overrides = []): CalculationRun
    {
        $defaults = [...$this->defaults($building), ...$overrides];
        $result = $this->preview($params, $defaults);

        return $this->runner->persistRun(
            $building,
            $result,
            $actor,
            $this->runner->resolveNormProfileData($building),
            array_filter([
                'energy_balance_run_id' => $this->runner->latestRun($building, 'energy_balance')?->id,
                'pv_sizing_run_id' => $this->runner->latestRun($building, 'pv_sizing')?->id,
                'quotation_id' => $this->referenceQuotation($building)?->id,
            ], static fn ($v) => $v !== null),
        );
    }

    /** @return array<string, array<int|string, mixed>> */
    public static function validationRules(): array
    {
        return [
            'price_currency' => ['nullable', 'in:USD,CDF'],
            'daily_consumption_wh' => ['nullable', 'numeric', 'gt:0'],
            'investment_cost_usd' => ['nullable', 'numeric', 'gt:0'],
            'solar_coverage_pct' => ['nullable', 'numeric', 'between:1,100'],
            'annual_pv_production_kwh' => ['nullable', 'numeric', 'gt:0'],
            'grid_tariff_per_kwh' => ['nullable', 'numeric', 'min:0'],
            'grid_availability_hours_per_day' => ['nullable', 'numeric', 'between:0,24'],
            'has_generator' => ['boolean'],
            'fuel_price_per_liter' => ['nullable', 'required_if:has_generator,true', 'numeric', 'gt:0'],
            'generator_kwh_per_liter' => ['nullable', 'numeric', 'between:0.5,6'],
            'annual_maintenance_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'energy_price_escalation_pct' => ['nullable', 'numeric', 'between:-10,50'],
            'maintenance_escalation_pct' => ['nullable', 'numeric', 'between:-10,50'],
            'discount_rate_pct' => ['nullable', 'numeric', 'between:0,50'],
            'analysis_years' => ['nullable', 'integer', 'between:1,40'],
            'panel_degradation_pct_per_year' => ['nullable', 'numeric', 'between:0,3'],
            'inverter_replacement_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'inverter_lifetime_years' => ['nullable', 'integer', 'between:1,40'],
            'battery_replacement_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'battery_lifetime_years' => ['nullable', 'integer', 'between:1,40'],
            'grid_emission_kg_per_kwh' => ['nullable', 'numeric', 'between:0,2'],
        ];
    }
}
