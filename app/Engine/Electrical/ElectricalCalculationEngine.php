<?php

declare(strict_types=1);

namespace App\Engine\Electrical;

use App\Engine\Electrical\DTO\CircuitInput;
use App\Engine\Electrical\DTO\EarthingInput;
use App\Engine\Electrical\DTO\ElectricalStudyInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;
use App\Engine\Support\NormProfileData;

final class ElectricalCalculationEngine
{
    private const REACTANCE_OHM_PER_M = 0.00008;

    public function calculate(ElectricalStudyInput $input, NormProfileData $norm): EngineResult
    {
        $issues = new IssueCollection;

        if (count($input->circuits) === 0 && $input->earthing === null) {
            $issues->addMissingData('NO_CIRCUITS', 'Aucun circuit électrique défini pour ce bâtiment.');

            return new EngineResult(
                moduleType: 'electrical_calc',
                status: $issues->resolveStatus(hasBlockingMissing: true),
                inputs: ['circuits_count' => 0],
                units: $this->units(),
                outputs: [],
                summaryMetrics: [],
                assumptions: $issues->assumptions(),
                missingData: $issues->missingData(),
                warnings: $issues->warnings(),
                errors: $issues->errors(),
            );
        }

        $issues->addAssumption(
            'IEC_REFERENCE_BASIS',
            "Dimensionnement basé sur {$norm->standardReference} (chute max DC {$norm->maxVdropDcPct}%, éclairage {$norm->maxVdropAcLightingPct}%, autres AC {$norm->maxVdropAcOtherPct}%). Méthode simplifiée des impédances pour Icc — soumise à validation par un ingénieur habilité."
        );

        $circuitResults = [];
        $nonCompliantCount = 0;

        foreach ($input->circuits as $circuit) {
            $res = $this->calculateCircuit($circuit, $norm, $issues);
            if (! $res['is_compliant']) {
                $nonCompliantCount++;
            }
            $circuitResults[] = $res;
        }

        $earthingResult = $input->earthing !== null
            ? $this->calculateEarthing($input->earthing, $norm, $issues)
            : null;

        $phaseBalance = $this->calculatePhaseBalancing($input->circuits, $input->buildingPhaseType, $norm, $issues);

        $outputs = [
            'circuits' => $circuitResults,
            'earthing' => $earthingResult,
            'phase_balancing' => $phaseBalance,
            'non_compliant_circuits_count' => $nonCompliantCount,
        ];

        return new EngineResult(
            moduleType: 'electrical_calc',
            status: $issues->resolveStatus(),
            inputs: [
                'circuits_count' => count($input->circuits),
                'building_phase_type' => $input->buildingPhaseType,
                'has_earthing_input' => $input->earthing !== null,
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: [
                'circuits_count' => count($circuitResults),
                'non_compliant_count' => $nonCompliantCount,
                'phase_imbalance_pct' => $phaseBalance['imbalance_pct'] ?? null,
                'earthing_resistance_ohm' => $earthingResult['effective_resistance_ohm'] ?? null,
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'IEC_60364_AMPACITY_VDROP',
                    'name' => 'Section conducteur & chute de tension (IEC 60364-5-52)',
                    'expression' => 'Ib ≤ In ≤ Iz = Iz0 × kT × kg ; ΔU = b · Ib · L · ((ρ/S)·cos φ + X·sin φ)',
                    'variables' => 'b = 2 (DC/1~) ou √3 (3~), L [m], S [mm²], X = 0,08 mΩ/m',
                    'validity_conditions' => 'BT ≤ 1 000 V AC / 1 500 V DC selon mode de pose et isolant déclarés.',
                    'limits' => 'Valider sur fiche câble constructeur ; Icc calculé par méthode simplifiée des impédances.',
                    'standard_ref' => 'IEC 60364-5-52 / IEC 60364-4-43 / IEC 60909-0',
                ],
                [
                    'code' => 'IEC_60364_4_41_EARTH',
                    'name' => 'Sécurité contact indirect (Régime TT)',
                    'expression' => 'Uc = Rt × IΔn ≤ UL',
                    'variables' => 'Rt [Ω], IΔn [A], UL [V]',
                    'validity_conditions' => 'Schéma de liaison à la terre TT.',
                    'limits' => 'Mesure tellurométrique réelle obligatoire sur site.',
                    'standard_ref' => 'IEC 60364-4-41',
                ],
            ],
        );
    }

    /** @return array<string, mixed> */
    private function calculateCircuit(CircuitInput $c, NormProfileData $norm, IssueCollection $issues): array
    {
        $isDc = $c->phaseAssignment === 'DC' || in_array($c->circuitType, ['pv_dc', 'battery_dc'], true);
        $isTri = ! $isDc && $c->phaseAssignment === 'L1L2L3';
        $pf = $isDc ? 1.0 : max(0.1, min(1.0, $c->powerFactor));
        $sinPhi = $isDc ? 0.0 : sqrt(max(0.0, 1.0 - $pf * $pf));

        // 1. Design current Ib
        if ($c->voltageV <= 0 || $c->powerW <= 0 || $c->lengthM <= 0) {
            $issues->addError('INVALID_CIRCUIT_PARAMS', "Paramètres tension/puissance/longueur invalides sur le circuit {$c->code}.");

            return [
                'code' => $c->code,
                'name' => $c->name,
                'is_compliant' => false,
                'error' => 'Paramètres invalides',
            ];
        }

        if ($isDc) {
            $ib = $c->powerW / $c->voltageV;
        } elseif ($isTri) {
            $ib = $c->powerW / (sqrt(3.0) * $c->voltageV * $pf);
        } else {
            $ib = $c->powerW / ($c->voltageV * $pf);
        }

        // Max allowable voltage drop according to NormProfile
        $maxVdropPct = match (true) {
            $isDc => $norm->maxVdropDcPct,
            $c->circuitType === 'lighting' => $norm->maxVdropAcLightingPct,
            default => $norm->maxVdropAcOtherPct,
        };

        $kT = IecCableTables::temperatureFactor($c->ambientTempC, $c->insulationType);
        $kG = IecCableTables::groupingFactor($c->groupingCircuitsCount);
        $correctionFactor = $kT * $kG;

        if ($correctionFactor <= 0) {
            $issues->addError('AMBIENT_TEMP_TOO_HIGH', "Circuit {$c->code} : température ambiante ({$c->ambientTempC} °C) incompatible avec l'isolant {$c->insulationType}.");

            return [
                'code' => $c->code,
                'name' => $c->name,
                'design_current_a' => round($ib, 2),
                'is_compliant' => false,
            ];
        }

        // Minimum standard protection rating In >= Ib
        $recommendedBreakerA = IecCableTables::nextStandardBreaker($ib);
        $targetAmpacityA = $recommendedBreakerA !== null ? (float) $recommendedBreakerA : $ib;

        $rho = IecCableTables::resistivity($c->conductorMaterial, $c->insulationType);
        $bFactor = $isTri ? sqrt(3.0) : 2.0;

        $selectedSection = null;
        $selectedIz = 0.0;
        $selectedVdropV = 0.0;
        $selectedVdropPct = 0.0;

        foreach (IecCableTables::STANDARD_SECTIONS_MM2 as $section) {
            // Minimum practical section for Aluminum is 16 mm²
            if (strtoupper($c->conductorMaterial) === 'AL' && $section < 16.0) {
                continue;
            }
            // Minimum 2.5 mm² for sockets/power, 1.5 mm² for lighting/control
            if ($c->circuitType === 'socket' && $section < 2.5) {
                continue;
            }

            $iz0 = IecCableTables::baseAmpacity($section, $c->conductorMaterial, $c->insulationType, $c->installationMethod, ! $isTri);
            $iz = $iz0 * $correctionFactor;
            $vdropV = $bFactor * $ib * $c->lengthM * (($rho / $section) * $pf + self::REACTANCE_OHM_PER_M * $sinPhi);
            $vdropPct = ($vdropV / $c->voltageV) * 100.0;

            if ($iz >= $targetAmpacityA && $vdropPct <= $maxVdropPct) {
                $selectedSection = $section;
                $selectedIz = $iz;
                $selectedVdropV = $vdropV;
                $selectedVdropPct = $vdropPct;
                break;
            }
        }

        $isCompliant = true;
        if ($selectedSection === null) {
            // Fallback to largest table section and emit explicit error
            $selectedSection = 300.0;
            $selectedIz = IecCableTables::baseAmpacity(300.0, $c->conductorMaterial, $c->insulationType, $c->installationMethod, ! $isTri) * $correctionFactor;
            $selectedVdropV = $bFactor * $ib * $c->lengthM * (($rho / 300.0) * $pf + self::REACTANCE_OHM_PER_M * $sinPhi);
            $selectedVdropPct = ($selectedVdropV / $c->voltageV) * 100.0;
            $isCompliant = false;
            $issues->addError(
                'CABLE_SECTION_EXCEEDS_300MM2',
                sprintf('Circuit %s (%s) : section requise supérieure à 300 mm² (Ib=%.1f A, ΔU=%.2f%%). Prévoir câbles en parallèle ou réduire la longueur.', $c->code, $c->name, $ib, $selectedVdropPct)
            );
        }

        // Simplified short-circuit current at circuit end (impedance method)
        $iccEndKa = null;
        if (! $isDc) {
            $upstreamIccA = max(100.0, $c->upstreamIccKa * 1000.0);
            $uPhase = $isTri ? ($c->voltageV / sqrt(3.0)) : $c->voltageV;
            $zUpstream = $uPhase / $upstreamIccA;
            $rUpstream = $zUpstream * 0.3;
            $xUpstream = $zUpstream * 0.95;

            $rhoCold = IecCableTables::resistivityCold20C($c->conductorMaterial);
            $rCable = ($rhoCold * $c->lengthM) / $selectedSection;
            $xCable = self::REACTANCE_OHM_PER_M * $c->lengthM;

            $loopMult = $isTri ? 1.0 : 2.0;
            $zTotal = sqrt(($rUpstream + $loopMult * $rCable) ** 2 + ($xUpstream + $loopMult * $xCable) ** 2);
            $iccEndKa = ($uPhase / max(0.0001, $zTotal)) / 1000.0;
        }

        $recommendedBreakingCapacityKa = $c->upstreamIccKa <= 6.0 ? 6 : ($c->upstreamIccKa <= 10.0 ? 10 : 15);
        $protectionNote = $isDc
            ? sprintf('Disjoncteur/Fusible DC %s A (courbe dédiée DC)', $recommendedBreakerA ?? 'spécial')
            : sprintf('Disjoncteur %s A courbe %s — PdC ≥ %d kA', $recommendedBreakerA ?? 'spécial', $c->circuitType === 'motor' ? 'D' : 'C', $recommendedBreakingCapacityKa);

        if ($selectedVdropPct > $maxVdropPct * 0.85 && $isCompliant) {
            $issues->addWarning(
                'VDROP_NEAR_LIMIT',
                sprintf('Circuit %s : chute de tension (%.2f%%) proche de la limite normative (%.2f%%).', $c->code, $selectedVdropPct, $maxVdropPct)
            );
        }

        return [
            'code' => $c->code,
            'name' => $c->name,
            'circuit_type' => $c->circuitType,
            'phase_assignment' => $c->phaseAssignment,
            'voltage_v' => $c->voltageV,
            'power_w' => $c->powerW,
            'length_m' => $c->lengthM,
            'design_current_a' => round($ib, 2),
            'correction_k_temp' => $kT,
            'correction_k_group' => $kG,
            'recommended_section_mm2' => $selectedSection,
            'corrected_ampacity_iz_a' => round($selectedIz, 1),
            'recommended_breaker_in_a' => $recommendedBreakerA,
            'protection_recommendation' => $protectionNote,
            'voltage_drop_v' => round($selectedVdropV, 2),
            'voltage_drop_pct' => round($selectedVdropPct, 3),
            'max_allowed_vdrop_pct' => $maxVdropPct,
            'icc_end_ka' => $iccEndKa !== null ? round($iccEndKa, 3) : null,
            'is_compliant' => $isCompliant,
        ];
    }

    /** @return array<string, mixed> */
    private function calculateEarthing(EarthingInput $e, NormProfileData $norm, IssueCollection $issues): array
    {
        $estimatedOhm = null;
        if ($e->measuredResistanceOhm !== null && $e->measuredResistanceOhm > 0) {
            $effectiveOhm = $e->measuredResistanceOhm;
            $source = 'mesurée sur site';
        } elseif ($e->soilResistivityOhmM !== null && $e->soilResistivityOhmM > 0 && $e->rodLengthM > 0) {
            // Simplified vertical rod formula Rt ≈ ρ / L, with parallel coupling factor (1.15 for multiple rods)
            $singleRod = $e->soilResistivityOhmM / $e->rodLengthM;
            $coupling = $e->rodCount > 1 ? 1.15 : 1.0;
            $estimatedOhm = ($singleRod / max(1, $e->rodCount)) * $coupling;
            $effectiveOhm = $estimatedOhm;
            $source = 'estimée (piquets verticaux)';
            $issues->addAssumption('EARTHING_ESTIMATE', 'Résistance de terre estimée via Rt ≈ (ρ/L)/n × k_couplage — une mesure tellurométrique réelle sur site reste obligatoire.');
        } else {
            $issues->addMissingData('MISSING_EARTHING_DATA', 'Résistivité du sol (Ω·m) ou mesure de résistance de terre manquante.');

            return [
                'earthing_system' => $e->earthingSystem,
                'effective_resistance_ohm' => null,
                'is_compliant' => false,
            ];
        }

        $idnA = max(0.01, $e->rcdSensitivityMa / 1000.0);
        $maxAllowedOhmTt = $norm->earthTouchVoltageLimitV / $idnA;
        $touchVoltageV = $effectiveOhm * $idnA;
        $isCompliant = true;

        if ($e->earthingSystem === 'TT' && $touchVoltageV > $norm->earthTouchVoltageLimitV) {
            $isCompliant = false;
            $issues->addError(
                'EARTHING_TOUCH_VOLTAGE_EXCEEDED',
                sprintf(
                    'Régime TT non conforme : Rt × IΔn = %.1f V > UL (%.0f V). Réduire la résistance de terre (≤ %.1f Ω) ou abaisser la sensibilité du DDR.',
                    $touchVoltageV,
                    $norm->earthTouchVoltageLimitV,
                    $maxAllowedOhmTt
                )
            );
        } elseif ($effectiveOhm > 100.0) {
            $issues->addWarning('HIGH_EARTH_RESISTANCE', sprintf('Résistance de prise de terre élevée (%.1f Ω). En pratique, viser ≤ 100 Ω (≤ 10 Ω pour parafoudres / tertiaire).', $effectiveOhm));
        }

        return [
            'earthing_system' => $e->earthingSystem,
            'source' => $source,
            'effective_resistance_ohm' => round($effectiveOhm, 2),
            'rcd_sensitivity_ma' => $e->rcdSensitivityMa,
            'touch_voltage_v' => round($touchVoltageV, 2),
            'max_touch_voltage_limit_v' => $norm->earthTouchVoltageLimitV,
            'max_allowed_resistance_ohm' => round($maxAllowedOhmTt, 1),
            'is_compliant' => $isCompliant,
        ];
    }

    /**
     * @param  array<int, CircuitInput>  $circuits
     * @return array<string, mixed>
     */
    private function calculatePhaseBalancing(array $circuits, string $buildingPhaseType, NormProfileData $norm, IssueCollection $issues): array
    {
        if ($buildingPhaseType !== 'three_phase') {
            return ['applicable' => false, 'imbalance_pct' => 0.0];
        }

        $totals = ['L1' => 0.0, 'L2' => 0.0, 'L3' => 0.0];
        $singlePhaseCircuits = [];

        foreach ($circuits as $c) {
            if (in_array($c->phaseAssignment, ['L1', 'L2', 'L3'], true)) {
                $totals[$c->phaseAssignment] += $c->powerW;
                $singlePhaseCircuits[] = ['code' => $c->code, 'name' => $c->name, 'power_w' => $c->powerW];
            } elseif ($c->phaseAssignment === 'L1L2L3') {
                $perPhase = $c->powerW / 3.0;
                $totals['L1'] += $perPhase;
                $totals['L2'] += $perPhase;
                $totals['L3'] += $perPhase;
            }
        }

        $avg = ($totals['L1'] + $totals['L2'] + $totals['L3']) / 3.0;
        $imbalancePct = $avg > 0
            ? ((max($totals) - min($totals)) / $avg) * 100.0
            : 0.0;

        if ($imbalancePct > $norm->phaseImbalanceWarnPct) {
            $issues->addWarning(
                'PHASE_IMBALANCE_HIGH',
                sprintf('Déséquilibre entre phases élevé (%.1f%% > %.1f%%). Consultez la proposition de rééquilibrage L1/L2/L3.', $imbalancePct, $norm->phaseImbalanceWarnPct)
            );
        }

        // Longest Processing Time (LPT) greedy rebalancing for single-phase circuits
        usort($singlePhaseCircuits, static fn ($a, $b): int => $b['power_w'] <=> $a['power_w']);
        $proposedTotals = ['L1' => 0.0, 'L2' => 0.0, 'L3' => 0.0];
        $proposal = [];
        foreach ($singlePhaseCircuits as $sc) {
            asort($proposedTotals);
            $targetPhase = array_key_first($proposedTotals);
            $proposedTotals[$targetPhase] += $sc['power_w'];
            $proposal[] = ['code' => $sc['code'], 'suggested_phase' => $targetPhase, 'power_w' => $sc['power_w']];
        }

        $propAvg = array_sum($proposedTotals) / 3.0;
        $proposedImbalancePct = $propAvg > 0
            ? ((max($proposedTotals) - min($proposedTotals)) / $propAvg) * 100.0
            : 0.0;

        return [
            'applicable' => true,
            'phase_loads_w' => [
                'L1' => round($totals['L1'], 1),
                'L2' => round($totals['L2'], 1),
                'L3' => round($totals['L3'], 1),
            ],
            'average_phase_load_w' => round($avg, 1),
            'imbalance_pct' => round($imbalancePct, 2),
            'is_balanced' => $imbalancePct <= $norm->phaseImbalanceWarnPct,
            'rebalancing_proposal' => $proposal,
            'proposed_imbalance_pct' => round($proposedImbalancePct, 2),
        ];
    }

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'design_current_a' => 'A',
            'recommended_section_mm2' => 'mm²',
            'corrected_ampacity_iz_a' => 'A',
            'voltage_drop_v' => 'V',
            'voltage_drop_pct' => '%',
            'icc_end_ka' => 'kA',
            'effective_resistance_ohm' => 'Ω',
        ];
    }
}
