<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Electrical\StandaloneElectricalEngine;
use App\Engine\Solar\ChargeControllerSizingEngine;
use App\Engine\Solar\DTO\ChargeControllerInput;
use App\Engine\Support\NormProfileData;
use App\Engine\Support\UnitConverter;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class V2ScientificEnginesTest extends TestCase
{
    public function test_unit_converter_performs_exact_si_and_temperature_conversions(): void
    {
        $this->assertEqualsWithDelta(1.5, UnitConverter::convert(1500.0, 'W', 'kW'), 1e-9);
        $this->assertEqualsWithDelta(3600000.0, UnitConverter::convert(1.0, 'kWh', 'J'), 1e-6);
        $this->assertEqualsWithDelta(250.0, UnitConverter::convert(0.25, 'kA', 'A'), 1e-9);
        $this->assertEqualsWithDelta(298.15, UnitConverter::convert(25.0, '°C', 'K'), 1e-9);
        $this->assertEqualsWithDelta(68.0, UnitConverter::convert(20.0, '°C', '°F'), 1e-9);

        $this->expectException(InvalidArgumentException::class);
        UnitConverter::convert(10.0, 'W', 'V');
    }

    public function test_mppt_charge_controller_sizing_reference_case(): void
    {
        $engine = new ChargeControllerSizingEngine();
        $norm = new NormProfileData();

        // Reference case: 4s × 2p = 8 panels × 550 Wp = 4400 Wp on 48 V bus
        // Voc_cold (Tmin=10°C, beta=-0.30%/°C) = 4 × 49.8 × (1 + (-0.003)*(-15)) = 4 × 49.8 × 1.045 = 208.164 V < 250 V
        // Required current = (4400 × 0.98 / 48) × 1.25 = 112.29 A -> requires 2 × 100 A MPPT controllers
        $res = $engine->calculate(new ChargeControllerInput(
            controllerType: 'MPPT',
            batteryBusVoltageV: 48.0,
            panelPowerWp: 550.0,
            panelVocV: 49.8,
            panelVmppV: 41.9,
            panelIscA: 13.9,
            panelImppA: 13.1,
            panelTempCoeffVocPctPerC: -0.30,
            panelTempCoeffVmppPctPerC: -0.34,
            panelNoctC: 45.0,
            panelsPerString: 4,
            parallelStrings: 2,
            siteTempMinC: 10.0,
            siteTempMaxC: 40.0,
            controllerMaxInputVoltageV: 250.0,
            controllerMpptMinV: 60.0,
            controllerMpptMaxV: 240.0,
            controllerMaxChargeCurrentA: 100.0,
            controllerMaxPvPowerW: 5800.0,
            controllerBatteryVoltageV: 48.0,
            controllerEfficiencyPct: 98.0,
            safetyFactor: 1.25,
        ), $norm);

        $this->assertTrue($res->outputs['is_compatible']);
        $this->assertEqualsWithDelta(208.16, $res->outputs['voc_cold_string_v'], 0.05);
        $this->assertEqualsWithDelta(112.29, $res->outputs['required_charge_current_a'], 0.05);
        $this->assertSame(2, $res->outputs['controllers_required']);
        $this->assertNotEmpty($res->formulas);
    }

    public function test_pwm_charge_controller_detects_severe_voltage_mismatch_and_overvoltage(): void
    {
        $engine = new ChargeControllerSizingEngine();
        $norm = new NormProfileData();

        // 2s × 2p high-voltage 60-cell panels (Vmpp=41.9V -> 83.8V string) on 24V PWM bus (max 50V input)
        $res = $engine->calculate(new ChargeControllerInput(
            controllerType: 'PWM',
            batteryBusVoltageV: 24.0,
            panelPowerWp: 550.0,
            panelVocV: 49.8,
            panelVmppV: 41.9,
            panelIscA: 13.9,
            panelsPerString: 2,
            parallelStrings: 2,
            siteTempMinC: 10.0,
            siteTempMaxC: 35.0,
            controllerMaxInputVoltageV: 50.0,
            controllerBatteryVoltageV: 24.0,
        ), $norm);

        $this->assertFalse($res->outputs['is_compatible']);
        $errorCodes = array_column($res->errors, 'code');
        $warnCodes = array_column($res->warnings, 'code');
        $this->assertContains('CONTROLLER_VOC_EXCEEDED', $errorCodes);
        $this->assertContains('PWM_SEVERE_MISMATCH', $warnCodes);
    }

    public function test_standalone_dc_ac1p_ac3p_and_installation_reference_calculations(): void
    {
        $engine = new StandaloneElectricalEngine();
        $norm = new NormProfileData();

        // 1. DC: 48V, 2400W => I = 50A, R = 0.96 Ohm, 10m cable => ΔU <= 2%
        $dc = $engine->calculateDc([
            'voltage_v' => 48,
            'power_w' => 2400,
            'duration_h' => 4,
            'length_m' => 10,
            'resistors_ohm' => [10, 10],
            'source_internal_resistance_ohm' => 0.05,
        ], $norm);

        $this->assertEqualsWithDelta(50.0, $dc->outputs['current_a'], 0.01);
        $this->assertEqualsWithDelta(0.96, $dc->outputs['resistance_ohm'], 0.001);
        $this->assertEqualsWithDelta(9.6, $dc->outputs['energy_kwh'], 0.001);
        $this->assertEqualsWithDelta(20.0, $dc->outputs['series_resistance_ohm'], 0.001);
        $this->assertEqualsWithDelta(5.0, $dc->outputs['parallel_resistance_ohm'], 0.001);
        $this->assertTrue($dc->outputs['cable']['is_compliant']);
        $this->assertGreaterThan(100.0, $dc->outputs['icc_dc_a']);

        // 2. AC Single-Phase: 230V, 3680W, cos phi = 0.8 => S = 4600 VA, Q = 2760 var, Ib = 20 A
        $ac1 = $engine->calculateAcSinglePhase([
            'voltage_v' => 230,
            'power_w' => 3680,
            'power_factor' => 0.80,
            'length_m' => 25,
        ], $norm);

        $this->assertEqualsWithDelta(4600.0, $ac1->outputs['apparent_power_va'], 0.1);
        $this->assertEqualsWithDelta(2760.0, $ac1->outputs['reactive_power_var'], 0.5);
        $this->assertEqualsWithDelta(20.0, $ac1->outputs['line_current_a'], 0.01);
        $this->assertSame(20, $ac1->outputs['cable']['recommended_breaker_in_a']);

        // 3. AC Three-Phase: 400V, 20000W, cos phi = 0.85 => Ib = 20000 / (sqrt(3)*400*0.85) = 33.96 A
        $ac3 = $engine->calculateAcThreePhase([
            'voltage_v' => 400,
            'power_w' => 20000,
            'power_factor' => 0.85,
            'length_m' => 40,
            'phase_l1_w' => 9000,
            'phase_l2_w' => 6000,
            'phase_l3_w' => 5000,
        ], $norm);

        $this->assertEqualsWithDelta(33.96, $ac3->outputs['line_current_a'], 0.05);
        $this->assertFalse($ac3->outputs['phase_balance']['is_balanced']);

        // 4. Specialized Installations: lighting, sockets, panel_board, earthing_rcd, surge_protection
        $light = $engine->calculateInstallation('lighting', ['area_m2' => 50, 'target_lux' => 300, 'fixture_lumens' => 3600, 'fixture_power_w' => 36], $norm);
        $this->assertGreaterThanOrEqual(7, $light->outputs['fixture_count']);

        $earth = $engine->calculateInstallation('earthing_rcd', ['earthing_system' => 'TT', 'measured_resistance_ohm' => 120, 'rcd_sensitivity_ma' => 500], $norm);
        $this->assertFalse($earth->outputs['is_compliant']); // 120 * 0.5A = 60V > 50V

        $spd = $engine->calculateInstallation('surge_protection', ['keraunic_ng' => 5.0, 'has_lightning_rod' => true, 'pv_cable_length_m' => 25], $norm);
        $this->assertTrue($spd->outputs['ac_spd_required']);
        $this->assertTrue($spd->outputs['dc_spd_required']);
    }
}
