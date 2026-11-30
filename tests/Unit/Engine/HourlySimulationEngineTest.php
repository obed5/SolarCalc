<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Simulation\DTO\HourlySimulationInput;
use App\Engine\Simulation\HourlySimulationEngine;
use PHPUnit\Framework\TestCase;

class HourlySimulationEngineTest extends TestCase
{
    public function test_24h_simulation_conserves_energy_and_respects_dod_floor(): void
    {
        $engine = new HourlySimulationEngine();
        $loadProfile = array_fill(0, 24, 500.0); // 12 kWh/day constant load

        $result = $engine->simulate(new HourlySimulationInput(
            horizon: '24h',
            installedPvWp: 4000.0,
            hspHoursPerDay: 5.0,
            performanceRatio: 0.78,
            hourlyLoadProfileW: $loadProfile,
            batteryCapacityWh: 15000.0,
            batteryDodPct: 80.0, // SOC floor = 20%
            batteryRoundTripEfficiencyPct: 95.0,
            batteryMaxChargePowerW: 3500.0,
            batteryMaxDischargePowerW: 4000.0,
            initialSocPct: 60.0,
            hasGridOrGenBackup: false,
        ));

        $this->assertEqualsWithDelta(0.0, $result->outputs['energy_balance_residual_wh'], 0.01);
        $this->assertGreaterThanOrEqual(20.0, $result->outputs['min_soc_observed_pct']);
        $this->assertCount(24, $result->outputs['hourly_series_24h']);
        $this->assertEqualsWithDelta(12.0, $result->outputs['total_load_kwh'], 0.05);
    }

    public function test_8760h_annual_simulation_detects_ens_when_off_grid_undersized(): void
    {
        $engine = new HourlySimulationEngine();
        $loadProfile = array_fill(0, 24, 1000.0); // 24 kWh/day

        $result = $engine->simulate(new HourlySimulationInput(
            horizon: '8760h',
            installedPvWp: 2000.0, // Way too small for 24 kWh/day
            hspHoursPerDay: 4.5,
            performanceRatio: 0.75,
            hourlyLoadProfileW: $loadProfile,
            batteryCapacityWh: 5000.0,
            batteryDodPct: 80.0,
            batteryRoundTripEfficiencyPct: 92.0,
            batteryMaxChargePowerW: 2000.0,
            batteryMaxDischargePowerW: 2000.0,
            initialSocPct: 50.0,
            hasGridOrGenBackup: false,
        ));

        $this->assertSame(8760, $result->outputs['steps_simulated']);
        $this->assertEqualsWithDelta(0.0, $result->outputs['energy_balance_residual_wh'], 0.05);
        $this->assertGreaterThan(0.0, $result->outputs['ens_kwh']);
        $this->assertCount(12, $result->outputs['monthly_summary']);
        $warningCodes = array_column($result->warnings, 'code');
        $this->assertContains('ENERGY_NOT_SUPPLIED', $warningCodes);
    }
}
