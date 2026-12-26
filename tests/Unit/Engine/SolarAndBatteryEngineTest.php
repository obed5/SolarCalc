<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Solar\BatterySizingEngine;
use App\Engine\Solar\DTO\BatterySizingInput;
use App\Engine\Solar\DTO\PvSizingInput;
use App\Engine\Solar\PvSizingEngine;
use PHPUnit\Framework\TestCase;

class SolarAndBatteryEngineTest extends TestCase
{
    public function test_pv_sizing_calculates_exact_panels_and_detects_roof_area_overflow(): void
    {
        $engine = new PvSizingEngine();

        // 24,000 Wh / (4.8 h * 0.75 PR) = 6,666.67 Wp -> ceil(6666.67 / 550) = 13 panels = 7.15 kWp
        $result = $engine->calculate(new PvSizingInput(
            dailyEnergyWh: 24000.0,
            hspHoursPerDay: 4.8,
            solarDataSource: 'PVGIS 5.2 SARAH2',
            panelPowerWp: 550.0,
            panelAreaM2: 2.58,
            panelWeightKg: 28.0,
            roofAreaM2: 25.0, // 13 * 2.58 = 33.54 m² > 25 m² -> should trigger error
            overridePr: 0.75,
        ));

        $this->assertSame(13, $result->outputs['panel_count']);
        $this->assertEqualsWithDelta(7.15, $result->outputs['installed_pv_kwp'], 0.001);
        $this->assertSame('invalid', $result->status);
        $this->assertSame('ROOF_AREA_EXCEEDED', $result->errors[0]['code']);
    }

    public function test_pv_sizing_reports_missing_hsp_gracefully(): void
    {
        $engine = new PvSizingEngine();
        $result = $engine->calculate(new PvSizingInput(
            dailyEnergyWh: 10000.0,
            hspHoursPerDay: null,
            solarDataSource: null,
            panelPowerWp: 550.0,
        ));

        $this->assertSame('incomplete', $result->status);
        $this->assertSame('MISSING_HSP', $result->missingData[0]['code']);
    }

    public function test_battery_sizing_computes_48v_lfp_bank_and_bms_limits(): void
    {
        $engine = new BatterySizingEngine();

        // Usable = 15,000 Wh * 1 day = 15,000 Wh
        // Gross = 15,000 / (0.85 * 0.95 * 0.94) = 19,761.5 Wh -> 411.7 Ah @ 48V -> 5 parallel 100Ah modules = 500Ah = 24 kWh
        $result = $engine->calculate(new BatterySizingInput(
            dailyEnergyWh: 15000.0,
            autonomyDays: 1.0,
            busVoltageV: 48.0,
            dodPct: 85.0,
            roundTripEfficiencyPct: 95.0,
            inverterEfficiencyPct: 94.0,
            unitVoltageV: 48.0,
            unitCapacityAh: 100.0,
            unitMaxChargeCurrentA: 50.0,
            unitMaxDischargeCurrentA: 80.0,
            maxLoadPowerW: 8000.0,
            installedPvPowerWp: 7000.0,
            chemistry: 'LFP',
        ));

        $this->assertSame(1, $result->outputs['series_count']);
        $this->assertSame(5, $result->outputs['parallel_strings']);
        $this->assertSame(5, $result->outputs['total_modules']);
        $this->assertEqualsWithDelta(24.0, $result->outputs['installed_energy_kwh'], 0.05);
        $this->assertEqualsWithDelta(400.0, $result->outputs['bms_max_discharge_current_a'], 0.1);
        $this->assertEmpty($result->errors);
    }

    public function test_battery_sizing_flags_bms_discharge_current_violation(): void
    {
        $engine = new BatterySizingEngine();

        $result = $engine->calculate(new BatterySizingInput(
            dailyEnergyWh: 3000.0,
            autonomyDays: 1.0,
            busVoltageV: 48.0,
            dodPct: 80.0,
            roundTripEfficiencyPct: 95.0,
            inverterEfficiencyPct: 94.0,
            unitVoltageV: 48.0,
            unitCapacityAh: 100.0,
            unitMaxChargeCurrentA: 50.0,
            unitMaxDischargeCurrentA: 50.0, // Only 1 module -> 50A max
            maxLoadPowerW: 5000.0,          // Requires ~123A at 43.2V!
        ));

        $this->assertSame('invalid', $result->status);
        $this->assertSame('BMS_DISCHARGE_CURRENT_EXCEEDED', $result->errors[0]['code']);
    }

    public function test_series_count_accepts_lfp_nominal_voltages_and_rejects_mismatches(): void
    {
        // Parc LFP « 48 V » : 51,2 V nominal, quelle que soit la composition
        $this->assertSame(1, BatterySizingEngine::seriesCount(48.0, 51.2));
        $this->assertSame(2, BatterySizingEngine::seriesCount(48.0, 25.6));
        $this->assertSame(4, BatterySizingEngine::seriesCount(48.0, 12.8));
        $this->assertSame(1, BatterySizingEngine::seriesCount(24.0, 25.6));
        $this->assertSame(4, BatterySizingEngine::seriesCount(48.0, 12.0));

        $this->assertNull(BatterySizingEngine::seriesCount(24.0, 51.2));
        $this->assertNull(BatterySizingEngine::seriesCount(12.0, 25.6));
        $this->assertNull(BatterySizingEngine::seriesCount(48.0, 36.0));
        $this->assertNull(BatterySizingEngine::seriesCount(48.0, 0.0));
    }
}
