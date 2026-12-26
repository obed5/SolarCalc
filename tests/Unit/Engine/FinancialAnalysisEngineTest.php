<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Finance\DTO\FinancialAnalysisInput;
use App\Engine\Finance\FinancialAnalysisEngine;
use PHPUnit\Framework\TestCase;

class FinancialAnalysisEngineTest extends TestCase
{
    private function baseInput(array $overrides = []): FinancialAnalysisInput
    {
        $defaults = [
            'dailyConsumptionWh' => 10000.0,
            'investmentCost' => 3500.0,
            'currency' => 'USD',
            'gridTariffPerKwh' => 0.10,
            'gridAvailabilityHoursPerDay' => 18.0,
            'hasGenerator' => true,
            'fuelPricePerLiter' => 1.5,
            'generatorKwhPerLiter' => 3.0,
            'annualMaintenanceCost' => 30.0,
            'energyPriceEscalationPct' => 0.0,
            'maintenanceEscalationPct' => 0.0,
            'discountRatePct' => 0.0,
            'analysisYears' => 10,
            'panelDegradationPctPerYear' => 0.0,
        ];

        return new FinancialAnalysisInput(...array_merge($defaults, $overrides));
    }

    public function test_baseline_cost_splits_grid_and_generator_by_supply_hours(): void
    {
        $out = (new FinancialAnalysisEngine)->calculate($this->baseInput())->outputs;

        // 3 650 kWh/an : 75 % réseau à 0,10 + 25 % groupe à 1,5/3 = 0,50 USD/kWh
        $this->assertEqualsWithDelta(273.75, $out['baseline_grid_cost'], 0.01);
        $this->assertEqualsWithDelta(456.25, $out['baseline_generator_cost'], 0.01);
        $this->assertEqualsWithDelta(730.0, $out['baseline_annual_cost'], 0.01);
        $this->assertEqualsWithDelta(304.2, $out['baseline_generator_liters'], 0.1);
        $this->assertEqualsWithDelta(0.2, $out['avoided_cost_per_kwh'], 1e-6);
    }

    public function test_surplus_of_sunny_months_is_never_counted_as_savings(): void
    {
        // 10 kWh/j consommés ; six mois à 5 kWh/j, six mois à 20 kWh/j : la moyenne dépasse le besoin, pas les mois sombres.
        $days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        $monthly = array_map(static fn (int $d, int $m): float => $d * ($m < 6 ? 5.0 : 20.0), $days, array_keys($days));
        $input = ['annualPvProductionKwh' => array_sum($monthly), 'monthlyPvProductionKwh' => $monthly];

        $out = (new FinancialAnalysisEngine)->calculate($this->baseInput($input))->outputs;
        $this->assertEqualsWithDelta(181 * 5.0 + 184 * 10.0, $out['cashflows'][0]['solar_kwh'], 0.1);

        $annualOnly = (new FinancialAnalysisEngine)->calculate($this->baseInput(['annualPvProductionKwh' => array_sum($monthly)]))->outputs;
        $this->assertEqualsWithDelta(3650.0, $annualOnly['cashflows'][0]['solar_kwh'], 0.1);
    }

    public function test_payback_npv_and_irr_without_replacements(): void
    {
        $result = (new FinancialAnalysisEngine)->calculate($this->baseInput());
        $out = $result->outputs;

        $this->assertContains($result->status, ['valid', 'valid_with_warnings']);
        $this->assertEqualsWithDelta(700.0, $out['year1_net_savings'], 0.01);
        $this->assertEqualsWithDelta(5.0, $out['payback_years'], 0.001);
        $this->assertEqualsWithDelta(5.0, $out['simple_payback_years'], 0.001);
        // r = 0 : VAN = gain net = 10 × 700 − 3 500
        $this->assertEqualsWithDelta(3500.0, $out['npv'], 0.01);
        $this->assertEqualsWithDelta(3500.0, $out['net_gain'], 0.01);
        // Annuité de 700 sur 10 ans pour 3 500 : TRI ≈ 15,1 %
        $this->assertGreaterThan(14.5, $out['irr_pct']);
        $this->assertLessThan(15.6, $out['irr_pct']);
        $this->assertCount(10, $out['cashflows']);
    }

    public function test_replacements_delay_payback_and_are_not_charged_in_final_year(): void
    {
        $out = (new FinancialAnalysisEngine)->calculate($this->baseInput([
            'inverterReplacementCost' => 1000.0,
            'inverterLifetimeYears' => 5,
        ]))->outputs;

        // Remplacement à l'année 5 seulement (l'année 10 est la dernière) ; cumul : -1000 (a5), -300 (a6), +400 (a7)
        $this->assertSame(['onduleur'], $out['cashflows'][4]['replacement_items']);
        $this->assertSame([], $out['cashflows'][9]['replacement_items']);
        $this->assertEqualsWithDelta(6 + 300 / 700, $out['payback_years'], 0.006);
    }

    public function test_pv_production_caps_savings_and_degradation_reduces_them(): void
    {
        $out = (new FinancialAnalysisEngine)->calculate($this->baseInput([
            'annualPvProductionKwh' => 1825.0,
            'panelDegradationPctPerYear' => 1.0,
        ]))->outputs;

        $this->assertEqualsWithDelta(1825.0, $out['cashflows'][0]['solar_kwh'], 0.1);
        $this->assertEqualsWithDelta(1825.0 * 0.99, $out['cashflows'][1]['solar_kwh'], 0.1);
    }

    public function test_unserved_energy_is_not_valued_and_co2_counts_diesel_only(): void
    {
        $result = (new FinancialAnalysisEngine)->calculate($this->baseInput([
            'hasGenerator' => false,
            'fuelPricePerLiter' => null,
        ]));
        $out = $result->outputs;

        $this->assertEqualsWithDelta(25.0, $out['unserved_share_pct'], 0.01);
        $this->assertEqualsWithDelta(273.75, $out['baseline_annual_cost'], 0.01);
        $codes = array_column($result->assumptions, 'code');
        $this->assertContains('UNSERVED_ENERGY_NOT_VALUED', $codes);
        $this->assertEqualsWithDelta(0.0, $out['co2_avoided_year1_kg'], 0.01);
    }

    public function test_generator_co2_is_computed_from_liters(): void
    {
        $out = (new FinancialAnalysisEngine)->calculate($this->baseInput())->outputs;

        // 912,5 kWh groupe / 3 kWh/L × 2,68 kg/L
        $this->assertEqualsWithDelta(912.5 / 3 * 2.68, $out['co2_avoided_year1_kg'], 0.1);
    }

    public function test_missing_investment_or_consumption_is_blocking(): void
    {
        $result = (new FinancialAnalysisEngine)->calculate($this->baseInput(['investmentCost' => null]));
        $this->assertSame('incomplete', $result->status);
        $this->assertSame([], $result->outputs);

        $result = (new FinancialAnalysisEngine)->calculate($this->baseInput(['dailyConsumptionWh' => 0.0]));
        $this->assertSame('incomplete', $result->status);
    }

    public function test_generator_without_fuel_price_is_blocking(): void
    {
        $result = (new FinancialAnalysisEngine)->calculate($this->baseInput(['fuelPricePerLiter' => null]));
        $this->assertSame('incomplete', $result->status);
        $this->assertContains('MISSING_FUEL_PRICE', array_column($result->missingData, 'code'));
    }

    public function test_no_baseline_cost_warns_and_no_payback(): void
    {
        $result = (new FinancialAnalysisEngine)->calculate($this->baseInput([
            'gridTariffPerKwh' => null,
            'hasGenerator' => false,
            'fuelPricePerLiter' => null,
        ]));

        $this->assertContains('NO_BASELINE_COST', array_column($result->warnings, 'code'));
        $this->assertNull($result->outputs['payback_years']);
    }
}
