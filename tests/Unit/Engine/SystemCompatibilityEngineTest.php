<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Compatibility\DTO\CompatibilityInput;
use App\Engine\Compatibility\SystemCompatibilityEngine;
use App\Engine\Support\NormProfileData;
use PHPUnit\Framework\TestCase;

class SystemCompatibilityEngineTest extends TestCase
{
    public function test_nominal_string_and_inverter_configuration_is_compatible(): void
    {
        $engine = new SystemCompatibilityEngine();
        $norm = new NormProfileData();

        // 10 x 550Wp (Voc=49.8V, Vmpp=41.9V, β=-0.28%/°C) on 1 MPPT of 550V max / 120-450V MPPT
        // At Tmin=10°C: Voc_panel = 49.8 * (1 + (-0.0028)*(-15)) = 51.89V -> string = 518.9V <= 550V
        $result = $engine->evaluate(new CompatibilityInput(
            panelWp: 550.0,
            panelVocV: 49.8,
            panelVmppV: 41.9,
            panelIscA: 13.9,
            panelImppA: 13.1,
            panelTempCoeffVocPctPerC: -0.28,
            panelTempCoeffVmppPctPerC: -0.34,
            panelNoctC: 45.0,
            panelMaxSeriesFuseA: 25.0,
            panelsPerString: 9,
            stringsPerMppt: 1,
            usedMpptCount: 2,
            siteTempMinC: 10.0,
            siteTempMaxC: 38.0,
            inverterRatedAcW: 10000.0,
            inverterSurgeW: 15000.0,
            inverterPhaseType: 'three_phase',
            inverterMaxPvPowerW: 13000.0,
            inverterMaxDcVoltageV: 550.0,
            inverterMpptMinV: 150.0,
            inverterMpptMaxV: 450.0,
            inverterMpptMaxCurrentA: 18.0,
            inverterMpptMaxIscA: 22.0,
            inverterMpptTrackers: 2,
            inverterBatteryVoltageV: 48.0,
            inverterMaxChargeCurrentA: 150.0,
            inverterMaxDischargeCurrentA: 180.0,
            buildingPhaseType: 'three_phase',
            buildingDemandPowerW: 7500.0,
            buildingPeakPowerW: 11000.0,
            batteryBusVoltageV: 48.0,
            batteryBmsMaxChargeA: 200.0,
            batteryBmsMaxDischargeA: 240.0,
        ), $norm);

        $this->assertTrue($result->outputs['is_compatible']);
        $this->assertEmpty($result->errors);
        $this->assertSame(18, $result->outputs['total_panels']);
        $this->assertEqualsWithDelta(467.02, $result->outputs['voc_cold_string_v'], 0.5);
    }

    public function test_cold_voc_exceeding_inverter_max_dc_voltage_raises_critical_error(): void
    {
        $engine = new SystemCompatibilityEngine();
        $norm = new NormProfileData();

        // 12 panels in series at 0°C: Voc_panel = 49.8 * (1 + 0.0028 * 25) = 53.29V -> 639.4V > 550V!
        $result = $engine->evaluate(new CompatibilityInput(
            panelWp: 550.0,
            panelVocV: 49.8,
            panelVmppV: 41.9,
            panelIscA: 13.9,
            panelImppA: 13.1,
            panelTempCoeffVocPctPerC: -0.28,
            panelTempCoeffVmppPctPerC: -0.34,
            panelNoctC: 45.0,
            panelMaxSeriesFuseA: 25.0,
            panelsPerString: 12,
            stringsPerMppt: 1,
            usedMpptCount: 1,
            siteTempMinC: 0.0,
            siteTempMaxC: 35.0,
            inverterRatedAcW: 8000.0,
            inverterSurgeW: 12000.0,
            inverterPhaseType: 'single_phase',
            inverterMaxPvPowerW: 10000.0,
            inverterMaxDcVoltageV: 550.0,
            inverterMpptMinV: 120.0,
            inverterMpptMaxV: 450.0,
            inverterMpptMaxCurrentA: 18.0,
            inverterMpptMaxIscA: 22.0,
            inverterMpptTrackers: 2,
        ), $norm);

        $this->assertSame('invalid', $result->status);
        $this->assertFalse($result->outputs['is_compatible']);
        $errorCodes = array_column($result->errors, 'code');
        $this->assertContains('VOC_COLD_EXCEEDS_MAX_DC', $errorCodes);
        $this->assertSame(10, $result->outputs['recommended_ns_max']);
    }

    public function test_three_parallel_strings_triggers_iec_62548_fuse_requirement(): void
    {
        $engine = new SystemCompatibilityEngine();
        $norm = new NormProfileData();

        $result = $engine->evaluate(new CompatibilityInput(
            panelWp: 450.0,
            panelVocV: 41.5,
            panelVmppV: 34.6,
            panelIscA: 13.8,
            panelImppA: 13.0,
            panelTempCoeffVocPctPerC: -0.28,
            panelTempCoeffVmppPctPerC: -0.34,
            panelNoctC: 45.0,
            panelMaxSeriesFuseA: 25.0,
            panelsPerString: 8,
            stringsPerMppt: 3,
            usedMpptCount: 1,
            siteTempMinC: 10.0,
            siteTempMaxC: 35.0,
            inverterRatedAcW: 15000.0,
            inverterSurgeW: 20000.0,
            inverterPhaseType: 'three_phase',
            inverterMaxPvPowerW: 20000.0,
            inverterMaxDcVoltageV: 800.0,
            inverterMpptMinV: 200.0,
            inverterMpptMaxV: 650.0,
            inverterMpptMaxCurrentA: 45.0,
            inverterMpptMaxIscA: 60.0,
            inverterMpptTrackers: 2,
        ), $norm);

        $this->assertTrue($result->outputs['string_fuse_required']);
        $warningCodes = array_column($result->warnings, 'code');
        $this->assertContains('STRING_FUSES_REQUIRED', $warningCodes);
    }
}
