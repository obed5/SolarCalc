<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Electrical\DTO\CircuitInput;
use App\Engine\Electrical\DTO\EarthingInput;
use App\Engine\Electrical\DTO\ElectricalStudyInput;
use App\Engine\Electrical\ElectricalCalculationEngine;
use App\Engine\Support\NormProfileData;
use PHPUnit\Framework\TestCase;

class ElectricalCalculationEngineTest extends TestCase
{
    public function test_it_sizes_single_phase_three_phase_and_dc_circuits_per_iec_limits(): void
    {
        $engine = new ElectricalCalculationEngine();
        $norm = new NormProfileData();

        $result = $engine->calculate(new ElectricalStudyInput(
            circuits: [
                new CircuitInput(
                    code: 'C-ECL-01',
                    name: 'Éclairage Bureau',
                    circuitType: 'lighting',
                    phaseAssignment: 'L1',
                    voltageV: 230.0,
                    powerW: 1150.0,
                    powerFactor: 0.95,
                    lengthM: 25.0,
                ),
                new CircuitInput(
                    code: 'C-MOT-01',
                    name: 'Compresseur Triphasé',
                    circuitType: 'motor',
                    phaseAssignment: 'L1L2L3',
                    voltageV: 400.0,
                    powerW: 15000.0,
                    powerFactor: 0.85,
                    lengthM: 45.0,
                ),
                new CircuitInput(
                    code: 'C-PV-01',
                    name: 'String PV 1',
                    circuitType: 'pv_dc',
                    phaseAssignment: 'DC',
                    voltageV: 400.0,
                    powerW: 5500.0,
                    powerFactor: 1.0,
                    lengthM: 35.0,
                ),
            ],
            earthing: new EarthingInput(
                earthingSystem: 'TT',
                soilResistivityOhmM: 120.0,
                rodLengthM: 2.0,
                rodCount: 2,
                rcdSensitivityMa: 30.0,
            ),
            buildingPhaseType: 'three_phase',
        ), $norm);

        $circuits = $result->outputs['circuits'];
        $this->assertCount(3, $circuits);

        // Lighting: Ib = 1150 / (230 * 0.95) = 5.26 A -> <= 3% vdrop
        $this->assertEqualsWithDelta(5.26, $circuits[0]['design_current_a'], 0.05);
        $this->assertLessThanOrEqual(3.0, $circuits[0]['voltage_drop_pct']);
        $this->assertTrue($circuits[0]['is_compliant']);

        // Motor 3-phase: Ib = 15000 / (sqrt(3) * 400 * 0.85) = 25.47 A -> breaker 32A
        $this->assertEqualsWithDelta(25.47, $circuits[1]['design_current_a'], 0.05);
        $this->assertSame(32, $circuits[1]['recommended_breaker_in_a']);
        $this->assertLessThanOrEqual(5.0, $circuits[1]['voltage_drop_pct']);

        // PV DC: Ib = 5500 / 400 = 13.75 A -> <= 2% vdrop
        $this->assertEqualsWithDelta(13.75, $circuits[2]['design_current_a'], 0.05);
        $this->assertLessThanOrEqual(2.0, $circuits[2]['voltage_drop_pct']);

        // Earthing TT: Rt = (120/2)/2 * 1.15 = 34.5 ohm, with 30mA RCD -> Uc = 1.04V <= 50V
        $this->assertTrue($result->outputs['earthing']['is_compliant']);
        $this->assertEqualsWithDelta(34.5, $result->outputs['earthing']['effective_resistance_ohm'], 0.2);
    }

    public function test_it_flags_unsafe_tt_earthing_and_high_phase_imbalance_with_rebalancing_proposal(): void
    {
        $engine = new ElectricalCalculationEngine();
        $norm = new NormProfileData();

        $result = $engine->calculate(new ElectricalStudyInput(
            circuits: [
                new CircuitInput('C1', 'Prises A', 'socket', 'L1', 230, 4000, 0.9, 15),
                new CircuitInput('C2', 'Clim A', 'hvac', 'L1', 230, 3500, 0.9, 20),
                new CircuitInput('C3', 'Clim B', 'hvac', 'L1', 230, 3500, 0.9, 20),
                new CircuitInput('C4', 'Éclairage', 'lighting', 'L2', 230, 500, 0.95, 15),
            ],
            earthing: new EarthingInput(
                earthingSystem: 'TT',
                soilResistivityOhmM: 400.0,
                rodLengthM: 1.5,
                rodCount: 1,
                rcdSensitivityMa: 500.0, // 266.7 Ω * 0.5A = 133V > 50V!
            ),
            buildingPhaseType: 'three_phase',
        ), $norm);

        $this->assertFalse($result->outputs['earthing']['is_compliant']);
        $this->assertFalse($result->outputs['phase_balancing']['is_balanced']);
        $this->assertLessThan(
            $result->outputs['phase_balancing']['imbalance_pct'],
            $result->outputs['phase_balancing']['proposed_imbalance_pct']
        );
        $errorCodes = array_column($result->errors, 'code');
        $this->assertContains('EARTHING_TOUCH_VOLTAGE_EXCEEDED', $errorCodes);
    }
}
