<?php

declare(strict_types=1);

namespace App\Engine\Electrical;

use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;
use App\Engine\Support\NormProfileData;

/**
 * Pure standalone electrical engineering calculation suite.
 * Covers: DC, AC Single-Phase, AC Three-Phase, and Specialized Installations
 * (lighting, sockets, specialized circuits, panel boards, earthing/RCD, surge protection).
 * Always honors the selected NormProfileData and exposes formulas, assumptions, and limits.
 */
final class StandaloneElectricalEngine
{
    private const REACTANCE_OHM_PER_M = 0.00008;

    /**
     * DC Calculator: Ohm's law, Power & Energy, Series/Parallel resistors,
     * DC voltage drop, conductor section sizing, DC protection & optional Icc DC.
     *
     * @param  array<string, mixed>  $params
     */
    public function calculateDc(array $params, NormProfileData $norm): EngineResult
    {
        $issues = new IssueCollection;

        $voltageV = isset($params['voltage_v']) && $params['voltage_v'] !== '' ? (float) $params['voltage_v'] : null;
        $currentA = isset($params['current_a']) && $params['current_a'] !== '' ? (float) $params['current_a'] : null;
        $resistanceOhm = isset($params['resistance_ohm']) && $params['resistance_ohm'] !== '' ? (float) $params['resistance_ohm'] : null;
        $powerW = isset($params['power_w']) && $params['power_w'] !== '' ? (float) $params['power_w'] : null;
        $durationH = (float) ($params['duration_h'] ?? 1.0);
        $lengthM = isset($params['length_m']) && $params['length_m'] !== '' ? (float) $params['length_m'] : null;
        $material = strtoupper((string) ($params['conductor_material'] ?? 'CU')) === 'AL' ? 'Al' : 'Cu';
        $insulation = strtoupper((string) ($params['insulation_type'] ?? 'XLPE')) === 'PVC' ? 'PVC' : 'XLPE';
        $method = strtoupper((string) ($params['installation_method'] ?? 'C'));
        $ambientTempC = (float) ($params['ambient_temp_c'] ?? $norm->defaultAmbientTempC);
        $grouping = max(1, (int) ($params['grouping_circuits_count'] ?? 1));
        $sourceInternalR = isset($params['source_internal_resistance_ohm']) && $params['source_internal_resistance_ohm'] !== ''
            ? (float) $params['source_internal_resistance_ohm']
            : null;
        $seriesResistors = array_values(array_filter(
            array_map('floatval', (array) ($params['resistors_ohm'] ?? [])),
            static fn (float $r): bool => $r > 0
        ));

        // Resolve Ohm's law & power from any 2 known quantities among (U, I, R, P)
        if ($voltageV !== null && $currentA !== null && $voltageV > 0 && $currentA > 0) {
            $powerW ??= $voltageV * $currentA;
            $resistanceOhm ??= $voltageV / $currentA;
        } elseif ($voltageV !== null && $powerW !== null && $voltageV > 0 && $powerW > 0) {
            $currentA = $powerW / $voltageV;
            $resistanceOhm ??= ($voltageV * $voltageV) / $powerW;
        } elseif ($voltageV !== null && $resistanceOhm !== null && $voltageV > 0 && $resistanceOhm > 0) {
            $currentA = $voltageV / $resistanceOhm;
            $powerW = $voltageV * $currentA;
        } elseif ($currentA !== null && $resistanceOhm !== null && $currentA > 0 && $resistanceOhm > 0) {
            $voltageV = $currentA * $resistanceOhm;
            $powerW = $voltageV * $currentA;
        } elseif ($powerW !== null && $currentA !== null && $powerW > 0 && $currentA > 0) {
            $voltageV = $powerW / $currentA;
            $resistanceOhm = $voltageV / $currentA;
        } elseif ($powerW !== null && $resistanceOhm !== null && $powerW > 0 && $resistanceOhm > 0) {
            $currentA = sqrt($powerW / $resistanceOhm);
            $voltageV = $currentA * $resistanceOhm;
        } else {
            $issues->addMissingData('INSUFFICIENT_DC_INPUTS', 'Renseignez au moins deux grandeurs positives parmi Tension (V), Courant (A), Puissance (W) ou Résistance (Ω).');

            return $this->emptyResult('standalone_dc', $params, $issues, $this->dcFormulas());
        }

        $energyWh = $powerW * max(0.0, $durationH);

        // Series / Parallel association if resistor list provided
        $rSeries = count($seriesResistors) > 0 ? array_sum($seriesResistors) : null;
        $rParallel = count($seriesResistors) > 0
            ? 1.0 / array_sum(array_map(static fn (float $r): float => 1.0 / $r, $seriesResistors))
            : null;

        // Cable & DC protection sizing if length provided
        $cable = null;
        $iccDcA = null;
        if ($lengthM !== null && $lengthM > 0) {
            $cable = $this->sizeConductor(
                ib: $currentA,
                voltageV: $voltageV,
                lengthM: $lengthM,
                pf: 1.0,
                isDc: true,
                isThreePhase: false,
                maxVdropPct: $norm->maxVdropDcPct,
                material: $material,
                insulation: $insulation,
                method: $method,
                ambientTempC: $ambientTempC,
                grouping: $grouping,
                issues: $issues,
                norm: $norm,
            );

            if ($sourceInternalR !== null && $sourceInternalR >= 0 && $cable['recommended_section_mm2'] > 0) {
                $rho20 = IecCableTables::resistivityCold20C($material);
                $rLoop = $sourceInternalR + (2.0 * $rho20 * $lengthM / $cable['recommended_section_mm2']);
                $iccDcA = $rLoop > 0 ? $voltageV / $rLoop : null;
            }
        }

        $issues->addAssumption(
            'DC_NORM_CONTEXT',
            sprintf('Référentiel %s (éd. %s) — limite chute de tension DC : %.1f%% ; pose %s, isolant %s, T_amb %.1f °C, %d circuit(s) groupé(s).', $norm->code, $norm->editionVersion, $norm->maxVdropDcPct, $method, $insulation, $ambientTempC, $grouping)
        );

        $outputs = [
            'voltage_v' => round($voltageV, 3),
            'current_a' => round($currentA, 3),
            'resistance_ohm' => round($resistanceOhm, 4),
            'power_w' => round($powerW, 2),
            'power_kw' => round($powerW / 1000.0, 4),
            'energy_wh' => round($energyWh, 2),
            'energy_kwh' => round($energyWh / 1000.0, 4),
            'series_resistance_ohm' => $rSeries !== null ? round($rSeries, 4) : null,
            'parallel_resistance_ohm' => $rParallel !== null ? round($rParallel, 4) : null,
            'cable' => $cable,
            'icc_dc_a' => $iccDcA !== null ? round($iccDcA, 1) : null,
            'norm_profile' => $norm->toArray(),
        ];

        return new EngineResult(
            moduleType: 'standalone_dc',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: [
                'voltage_v' => 'V', 'current_a' => 'A', 'resistance_ohm' => 'Ω',
                'power_w' => 'W', 'energy_kwh' => 'kWh', 'icc_dc_a' => 'A',
            ],
            outputs: $outputs,
            summaryMetrics: [
                'voltage_v' => $outputs['voltage_v'],
                'current_a' => $outputs['current_a'],
                'power_w' => $outputs['power_w'],
                'recommended_section_mm2' => $cable['recommended_section_mm2'] ?? null,
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: $this->dcFormulas(),
        );
    }

    /**
     * AC Single-Phase Calculator: P, S, Q, cos φ, Ib, voltage drop, cable section & protection.
     *
     * @param  array<string, mixed>  $params
     */
    public function calculateAcSinglePhase(array $params, NormProfileData $norm): EngineResult
    {
        return $this->calculateAc($params, $norm, isThreePhase: false);
    }

    /**
     * AC Three-Phase Calculator: P, S, Q, cos φ, IL, voltage drop, phase balancing, cable & protection.
     *
     * @param  array<string, mixed>  $params
     */
    public function calculateAcThreePhase(array $params, NormProfileData $norm): EngineResult
    {
        return $this->calculateAc($params, $norm, isThreePhase: true);
    }

    /**
     * Specialized Installation Calculators: lighting, sockets, specialized_circuit,
     * panel_board, earthing_rcd, surge_protection.
     *
     * @param  array<string, mixed>  $params
     */
    public function calculateInstallation(string $kind, array $params, NormProfileData $norm): EngineResult
    {
        $issues = new IssueCollection;

        return match ($kind) {
            'lighting' => $this->calcLighting($params, $norm, $issues),
            'sockets' => $this->calcSockets($params, $norm, $issues),
            'specialized_circuit' => $this->calcSpecialized($params, $norm, $issues),
            'panel_board' => $this->calcPanelBoard($params, $norm, $issues),
            'earthing_rcd' => $this->calcEarthingRcd($params, $norm, $issues),
            'surge_protection' => $this->calcSurgeProtection($params, $norm, $issues),
            default => $this->emptyResult('standalone_installation', $params, (static function (IssueCollection $ic) use ($kind): IssueCollection {
                $ic->addError('UNKNOWN_INSTALL_CALC', "Calculateur d'installation inconnu : {$kind}.");

                return $ic;
            })($issues), []),
        };
    }

    /** @param array<string, mixed> $params */
    private function calculateAc(array $params, NormProfileData $norm, bool $isThreePhase): EngineResult
    {
        $issues = new IssueCollection;
        $moduleType = $isThreePhase ? 'standalone_ac_3p' : 'standalone_ac_1p';

        $voltageV = (float) ($params['voltage_v'] ?? ($isThreePhase ? $norm->nominalVoltageTriV : $norm->nominalVoltageMonoV));
        $pf = (float) ($params['power_factor'] ?? 0.85);
        $powerW = isset($params['power_w']) && $params['power_w'] !== '' ? (float) $params['power_w'] : null;
        $currentA = isset($params['current_a']) && $params['current_a'] !== '' ? (float) $params['current_a'] : null;
        $apparentVa = isset($params['apparent_va']) && $params['apparent_va'] !== '' ? (float) $params['apparent_va'] : null;
        $lengthM = isset($params['length_m']) && $params['length_m'] !== '' ? (float) $params['length_m'] : null;
        $usage = (string) ($params['usage'] ?? 'other');
        $material = strtoupper((string) ($params['conductor_material'] ?? 'CU')) === 'AL' ? 'Al' : 'Cu';
        $insulation = strtoupper((string) ($params['insulation_type'] ?? 'XLPE')) === 'PVC' ? 'PVC' : 'XLPE';
        $method = strtoupper((string) ($params['installation_method'] ?? 'C'));
        $ambientTempC = (float) ($params['ambient_temp_c'] ?? $norm->defaultAmbientTempC);
        $grouping = max(1, (int) ($params['grouping_circuits_count'] ?? 1));

        if ($voltageV <= 0 || $pf <= 0 || $pf > 1.0) {
            $issues->addError('INVALID_AC_PARAMS', 'Tension doit être > 0 V et facteur de puissance cos(φ) dans ]0, 1].');

            return $this->emptyResult($moduleType, $params, $issues, $this->acFormulas($isThreePhase));
        }

        $sqrt3 = $isThreePhase ? sqrt(3.0) : 1.0;

        if ($powerW !== null && $powerW > 0) {
            $apparentVa = $powerW / $pf;
            $currentA = $powerW / ($sqrt3 * $voltageV * $pf);
        } elseif ($currentA !== null && $currentA > 0) {
            $apparentVa = $sqrt3 * $voltageV * $currentA;
            $powerW = $apparentVa * $pf;
        } elseif ($apparentVa !== null && $apparentVa > 0) {
            $powerW = $apparentVa * $pf;
            $currentA = $apparentVa / ($sqrt3 * $voltageV);
        } else {
            $issues->addMissingData('INSUFFICIENT_AC_INPUTS', 'Renseignez Puissance active (W), Courant (A) ou Puissance apparente (VA).');

            return $this->emptyResult($moduleType, $params, $issues, $this->acFormulas($isThreePhase));
        }

        $sinPhi = sqrt(max(0.0, 1.0 - $pf * $pf));
        $reactiveVar = $apparentVa * $sinPhi;

        if ($pf < 0.85) {
            $issues->addWarning('LOW_POWER_FACTOR', sprintf('Facteur de puissance faible (cos φ = %.2f) : envisager une compensation d\'énergie réactive.', $pf));
        }

        $maxVdrop = $usage === 'lighting' ? $norm->maxVdropAcLightingPct : $norm->maxVdropAcOtherPct;
        $cable = ($lengthM !== null && $lengthM > 0)
            ? $this->sizeConductor(
                ib: $currentA,
                voltageV: $voltageV,
                lengthM: $lengthM,
                pf: $pf,
                isDc: false,
                isThreePhase: $isThreePhase,
                maxVdropPct: $maxVdrop,
                material: $material,
                insulation: $insulation,
                method: $method,
                ambientTempC: $ambientTempC,
                grouping: $grouping,
                issues: $issues,
                norm: $norm,
            )
            : null;

        // Optional 3-phase balancing check
        $phaseBalance = null;
        if ($isThreePhase && isset($params['phase_l1_w'], $params['phase_l2_w'], $params['phase_l3_w'])) {
            $l1 = max(0.0, (float) $params['phase_l1_w']);
            $l2 = max(0.0, (float) $params['phase_l2_w']);
            $l3 = max(0.0, (float) $params['phase_l3_w']);
            $avg = ($l1 + $l2 + $l3) / 3.0;
            $imbalance = $avg > 0 ? ((max($l1, $l2, $l3) - min($l1, $l2, $l3)) / $avg) * 100.0 : 0.0;
            if ($imbalance > $norm->phaseImbalanceWarnPct) {
                $issues->addWarning('PHASE_IMBALANCE', sprintf('Déséquilibre entre phases de %.1f%% (> %.1f%%).', $imbalance, $norm->phaseImbalanceWarnPct));
            }
            $phaseBalance = [
                'l1_w' => round($l1, 1),
                'l2_w' => round($l2, 1),
                'l3_w' => round($l3, 1),
                'imbalance_pct' => round($imbalance, 2),
                'is_balanced' => $imbalance <= $norm->phaseImbalanceWarnPct,
            ];
        }

        $issues->addAssumption(
            'AC_NORM_CONTEXT',
            sprintf('Référentiel %s (éd. %s, %d Hz) — chute max %.1f%% (%s), pose %s, isolant %s, T_amb %.1f °C, %d circuit(s) groupé(s).', $norm->code, $norm->editionVersion, $norm->frequencyHz, $maxVdrop, $usage === 'lighting' ? 'éclairage' : 'autres usages', $method, $insulation, $ambientTempC, $grouping)
        );

        $outputs = [
            'system' => $isThreePhase ? 'AC_3P' : 'AC_1P',
            'voltage_v' => round($voltageV, 1),
            'frequency_hz' => $norm->frequencyHz,
            'power_factor' => round($pf, 3),
            'active_power_w' => round($powerW, 2),
            'active_power_kw' => round($powerW / 1000.0, 4),
            'apparent_power_va' => round($apparentVa, 2),
            'apparent_power_kva' => round($apparentVa / 1000.0, 4),
            'reactive_power_var' => round($reactiveVar, 2),
            'reactive_power_kvar' => round($reactiveVar / 1000.0, 4),
            'line_current_a' => round($currentA, 2),
            'cable' => $cable,
            'phase_balance' => $phaseBalance,
            'norm_profile' => $norm->toArray(),
        ];

        return new EngineResult(
            moduleType: $moduleType,
            status: $issues->resolveStatus(),
            inputs: $params,
            units: [
                'active_power_w' => 'W', 'apparent_power_va' => 'VA', 'reactive_power_var' => 'var',
                'line_current_a' => 'A',
            ],
            outputs: $outputs,
            summaryMetrics: [
                'line_current_a' => $outputs['line_current_a'],
                'active_power_kw' => $outputs['active_power_kw'],
                'apparent_power_kva' => $outputs['apparent_power_kva'],
                'recommended_section_mm2' => $cable['recommended_section_mm2'] ?? null,
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: $this->acFormulas($isThreePhase),
        );
    }

    /** @return array<string, mixed> */
    private function sizeConductor(
        float $ib,
        float $voltageV,
        float $lengthM,
        float $pf,
        bool $isDc,
        bool $isThreePhase,
        float $maxVdropPct,
        string $material,
        string $insulation,
        string $method,
        float $ambientTempC,
        int $grouping,
        IssueCollection $issues,
        NormProfileData $norm,
        float $minSectionMm2 = 1.5,
    ): array {
        $kT = IecCableTables::temperatureFactor($ambientTempC, $insulation);
        $kG = IecCableTables::groupingFactor($grouping);
        $kTotal = $kT * $kG;

        if ($kTotal <= 0) {
            $issues->addError('AMBIENT_TEMP_EXCEEDED', "Température ambiante ({$ambientTempC} °C) incompatible avec l'isolant {$insulation}.");

            return ['recommended_section_mm2' => 0.0, 'is_compliant' => false];
        }

        $breakerA = IecCableTables::nextStandardBreaker($ib);
        $targetAmpacity = $breakerA !== null ? (float) $breakerA : $ib;
        $rho = IecCableTables::resistivity($material, $insulation);
        $sinPhi = $isDc ? 0.0 : sqrt(max(0.0, 1.0 - $pf * $pf));
        $bFactor = $isThreePhase ? sqrt(3.0) : 2.0;

        $selectedSection = null;
        $selectedIz = 0.0;
        $selectedVdropV = 0.0;
        $selectedVdropPct = 0.0;

        foreach (IecCableTables::STANDARD_SECTIONS_MM2 as $section) {
            if ($section < $minSectionMm2) {
                continue;
            }
            if (strtoupper($material) === 'AL' && $section < 16.0) {
                continue;
            }
            $iz0 = IecCableTables::baseAmpacity($section, $material, $insulation, $method, ! $isThreePhase);
            $iz = $iz0 * $kTotal;
            $vdropV = $bFactor * $ib * $lengthM * (($rho / $section) * $pf + ($isDc ? 0.0 : self::REACTANCE_OHM_PER_M * $sinPhi));
            $vdropPct = ($vdropV / $voltageV) * 100.0;

            if ($iz >= $targetAmpacity && $vdropPct <= $maxVdropPct) {
                $selectedSection = $section;
                $selectedIz = $iz;
                $selectedVdropV = $vdropV;
                $selectedVdropPct = $vdropPct;
                break;
            }
        }

        $isCompliant = true;
        if ($selectedSection === null) {
            $selectedSection = 300.0;
            $selectedIz = IecCableTables::baseAmpacity(300.0, $material, $insulation, $method, ! $isThreePhase) * $kTotal;
            $selectedVdropV = $bFactor * $ib * $lengthM * (($rho / 300.0) * $pf + ($isDc ? 0.0 : self::REACTANCE_OHM_PER_M * $sinPhi));
            $selectedVdropPct = ($selectedVdropV / $voltageV) * 100.0;
            $isCompliant = false;
            $issues->addError('SECTION_OVER_300MM2', sprintf('Section requise > 300 mm² (Ib=%.1f A, ΔU=%.2f%%). Prévoir conducteurs en parallèle.', $ib, $selectedVdropPct));
        } elseif ($selectedVdropPct > $maxVdropPct * 0.85) {
            $issues->addWarning('VDROP_NEAR_LIMIT', sprintf('Chute de tension (%.2f%%) proche du seuil normatif (%.1f%%).', $selectedVdropPct, $maxVdropPct));
        }

        return [
            'material' => $material,
            'insulation' => $insulation,
            'installation_method' => $method,
            'ambient_temp_c' => $ambientTempC,
            'grouping_circuits_count' => $grouping,
            'k_temp' => round($kT, 3),
            'k_group' => round($kG, 3),
            'recommended_section_mm2' => $selectedSection,
            'corrected_ampacity_iz_a' => round($selectedIz, 1),
            'recommended_breaker_in_a' => $breakerA,
            'protection_label' => $isDc
                ? sprintf('Disjoncteur / Fusible DC %s A (courbe dédiée DC)', $breakerA ?? 'spécial')
                : sprintf('Disjoncteur AC %s A (Ib ≤ In ≤ Iz)', $breakerA ?? 'spécial'),
            'voltage_drop_v' => round($selectedVdropV, 2),
            'voltage_drop_pct' => round($selectedVdropPct, 3),
            'max_vdrop_pct' => $maxVdropPct,
            'norm_reference' => $norm->standardReference,
            'is_compliant' => $isCompliant,
        ];
    }

    /** @param array<string, mixed> $params */
    private function calcLighting(array $params, NormProfileData $norm, IssueCollection $issues): EngineResult
    {
        $areaM2 = (float) ($params['area_m2'] ?? 0);
        $targetLux = (float) ($params['target_lux'] ?? 300);
        $lampLumens = (float) ($params['fixture_lumens'] ?? 3600);
        $lampPowerW = (float) ($params['fixture_power_w'] ?? 36);
        $utilFactor = (float) ($params['utilization_factor'] ?? 0.70);
        $maintFactor = (float) ($params['maintenance_factor'] ?? 0.80);
        $lengthM = (float) ($params['length_m'] ?? 25);

        if ($areaM2 <= 0 || $targetLux <= 0 || $lampLumens <= 0 || $lampPowerW <= 0) {
            $issues->addMissingData('INVALID_LIGHTING_INPUT', 'Surface (m²), éclairement cible (lux), flux (lm) et puissance luminaire (W) doivent être positifs.');

            return $this->emptyResult('standalone_lighting', $params, $issues, []);
        }

        $totalFluxLm = ($targetLux * $areaM2) / max(0.1, $utilFactor * $maintFactor);
        $fixtureCount = (int) ceil($totalFluxLm / $lampLumens);
        $totalPowerW = $fixtureCount * $lampPowerW;
        $voltageV = $norm->nominalVoltageMonoV;
        $ib = $totalPowerW / ($voltageV * 0.95);
        $circuitsRecommended = max(1, (int) ceil($fixtureCount / 8));

        $cable = $this->sizeConductor(
            ib: $ib,
            voltageV: $voltageV,
            lengthM: max(1.0, $lengthM),
            pf: 0.95,
            isDc: false,
            isThreePhase: false,
            maxVdropPct: $norm->maxVdropAcLightingPct,
            material: 'Cu',
            insulation: 'PVC',
            method: 'B1',
            ambientTempC: $norm->defaultAmbientTempC,
            grouping: 1,
            issues: $issues,
            norm: $norm,
            minSectionMm2: 1.5,
        );

        $issues->addAssumption('LIGHTING_METHOD', sprintf('Méthode du flux total (Cu=%.2f, MF=%.2f, cos φ=0,95, max 8 points/circuit indicatif, ΔU ≤ %.1f%%).', $utilFactor, $maintFactor, $norm->maxVdropAcLightingPct));

        return new EngineResult(
            moduleType: 'standalone_lighting',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: ['total_flux_lm' => 'lm', 'total_power_w' => 'W', 'design_current_a' => 'A'],
            outputs: [
                'total_flux_lm' => round($totalFluxLm, 0),
                'fixture_count' => $fixtureCount,
                'total_power_w' => round($totalPowerW, 1),
                'power_density_w_m2' => round($totalPowerW / $areaM2, 2),
                'design_current_a' => round($ib, 2),
                'recommended_circuits_count' => $circuitsRecommended,
                'recommended_breaker_per_circuit_a' => 10,
                'cable' => $cable,
            ],
            summaryMetrics: ['fixture_count' => $fixtureCount, 'total_power_w' => round($totalPowerW, 1)],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [[
                'code' => 'LIGHTING_FLUX',
                'name' => 'Nombre de luminaires (méthode du flux)',
                'expression' => 'Φ_tot = (E_lux × S) / (Cu × MF) ; N = ⌈Φ_tot / Φ_luminaire⌉',
                'variables' => 'E_lux [lx], S [m²], Cu [-], MF [-], Φ [lm]',
                'validity_conditions' => 'Éclairage intérieur uniforme sur plan utile horizontal.',
                'limits' => 'Pour projets tertiaires/industriels précis, valider par simulation photométrique (DIALux/Relux).',
                'standard_ref' => 'EN 12464-1 / ISO/CIE 8995-1',
            ]],
        );
    }

    /** @param array<string, mixed> $params */
    private function calcSockets(array $params, NormProfileData $norm, IssueCollection $issues): EngineResult
    {
        $socketCount = max(1, (int) ($params['socket_count'] ?? 8));
        $circuitSection = (float) ($params['section_mm2'] ?? 2.5);
        $lengthM = max(1.0, (float) ($params['length_m'] ?? 25.0));

        $maxPerCircuit = $circuitSection >= 2.5 ? 12 : 8;
        $breakerInA = $circuitSection >= 2.5 ? 20 : 16;
        $minCircuits = (int) ceil($socketCount / $maxPerCircuit);
        $estimatedPowerPerCircuitW = min($breakerInA * $norm->nominalVoltageMonoV * 0.8, 3600.0);
        $ib = $estimatedPowerPerCircuitW / ($norm->nominalVoltageMonoV * 0.9);

        $cable = $this->sizeConductor(
            ib: $ib,
            voltageV: $norm->nominalVoltageMonoV,
            lengthM: $lengthM,
            pf: 0.9,
            isDc: false,
            isThreePhase: false,
            maxVdropPct: $norm->maxVdropAcOtherPct,
            material: 'Cu',
            insulation: 'PVC',
            method: 'B1',
            ambientTempC: $norm->defaultAmbientTempC,
            grouping: 1,
            issues: $issues,
            norm: $norm,
            minSectionMm2: max(1.5, $circuitSection),
        );

        $issues->addAssumption('SOCKETS_RULE', sprintf('Règle indicative BT (%s) : jusqu\'à %d socles sur disjoncteur %d A / %.1f mm² Cu avec DDR 30 mA obligatoire en tête.', $norm->code, $maxPerCircuit, $breakerInA, $circuitSection));

        return new EngineResult(
            moduleType: 'standalone_sockets',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: ['estimated_power_per_circuit_w' => 'W', 'design_current_a' => 'A'],
            outputs: [
                'socket_count' => $socketCount,
                'max_sockets_per_circuit' => $maxPerCircuit,
                'min_circuits_required' => $minCircuits,
                'recommended_breaker_in_a' => $breakerInA,
                'rcd_required' => 'DDR 30 mA Type A ou AC',
                'design_current_a' => round($ib, 2),
                'cable' => $cable,
            ],
            summaryMetrics: ['min_circuits_required' => $minCircuits, 'recommended_breaker_in_a' => $breakerInA],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [[
                'code' => 'SOCKETS_CIRCUITS',
                'name' => 'Répartition des circuits prises de courant',
                'expression' => 'N_circuits = ⌈N_socles / N_max_par_circuit⌉ ; DDR 30 mA obligatoire',
                'variables' => 'N_socles, N_max = 8 (1,5 mm²/16 A) ou 12 (2,5 mm²/20 A)',
                'validity_conditions' => 'Prises confort 16 A 2P+T sous 230 V.',
                'limits' => 'Les appareils > 2 000 W (four, lave-linge, climatiseur) exigent un circuit spécialisé dédié.',
                'standard_ref' => 'IEC 60364-4-41 / NF C 15-100 (indicatif)',
            ]],
        );
    }

    /** @param array<string, mixed> $params */
    private function calcSpecialized(array $params, NormProfileData $norm, IssueCollection $issues): EngineResult
    {
        $powerW = (float) ($params['power_w'] ?? 0);
        $isThreePhase = (bool) ($params['is_three_phase'] ?? false);
        $isMotor = (bool) ($params['is_motor'] ?? false);
        $pf = (float) ($params['power_factor'] ?? ($isMotor ? 0.80 : 0.95));
        $lengthM = max(1.0, (float) ($params['length_m'] ?? 20.0));
        $voltageV = (float) ($params['voltage_v'] ?? ($isThreePhase ? $norm->nominalVoltageTriV : $norm->nominalVoltageMonoV));

        if ($powerW <= 0) {
            $issues->addMissingData('MISSING_POWER', 'Puissance de la charge spécialisée requise (> 0 W).');

            return $this->emptyResult('standalone_specialized', $params, $issues, []);
        }

        $ib = $isThreePhase
            ? $powerW / (sqrt(3.0) * $voltageV * $pf)
            : $powerW / ($voltageV * $pf);

        $cable = $this->sizeConductor(
            ib: $ib,
            voltageV: $voltageV,
            lengthM: $lengthM,
            pf: $pf,
            isDc: false,
            isThreePhase: $isThreePhase,
            maxVdropPct: $norm->maxVdropAcOtherPct,
            material: 'Cu',
            insulation: 'XLPE',
            method: (string) ($params['installation_method'] ?? 'C'),
            ambientTempC: (float) ($params['ambient_temp_c'] ?? $norm->defaultAmbientTempC),
            grouping: max(1, (int) ($params['grouping_circuits_count'] ?? 1)),
            issues: $issues,
            norm: $norm,
            minSectionMm2: 2.5,
        );

        $curve = $isMotor ? 'D (ou aM + relais thermique)' : 'C';
        $rcdType = $isMotor ? 'Type A / F (ou B si variateur de fréquence)' : 'Type A (30 mA)';
        $issues->addAssumption('SPECIALIZED_CIRCUIT', sprintf('Circuit dédié %s sous %.0f V, cos φ=%.2f, courbe %s, protection différentielle %s.', $isThreePhase ? 'triphasé' : 'monophasé', $voltageV, $pf, $curve, $rcdType));

        return new EngineResult(
            moduleType: 'standalone_specialized',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: ['design_current_a' => 'A'],
            outputs: [
                'design_current_a' => round($ib, 2),
                'breaker_curve' => $curve,
                'rcd_recommendation' => $rcdType,
                'cable' => $cable,
            ],
            summaryMetrics: ['design_current_a' => round($ib, 2), 'recommended_section_mm2' => $cable['recommended_section_mm2'] ?? null],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: $this->acFormulas($isThreePhase),
        );
    }

    /** @param array<string, mixed> $params */
    private function calcPanelBoard(array $params, NormProfileData $norm, IssueCollection $issues): EngineResult
    {
        $totalInstalledW = (float) ($params['total_installed_w'] ?? 0);
        $diversityFactor = (float) ($params['diversity_factor'] ?? 0.70);
        $reservePct = (float) ($params['reserve_pct'] ?? 20.0);
        $isThreePhase = (bool) ($params['is_three_phase'] ?? true);
        $pf = (float) ($params['power_factor'] ?? 0.85);
        $circuitsCount = max(1, (int) ($params['circuits_count'] ?? 12));

        if ($totalInstalledW <= 0) {
            $issues->addMissingData('MISSING_INSTALLED_POWER', 'Puissance installée totale requise (> 0 W).');

            return $this->emptyResult('standalone_panel_board', $params, $issues, []);
        }

        $demandW = $totalInstalledW * max(0.1, min(1.0, $diversityFactor));
        $designPowerW = $demandW * (1.0 + max(0.0, $reservePct) / 100.0);
        $designApparentVa = $designPowerW / max(0.2, min(1.0, $pf));
        $voltageV = $isThreePhase ? $norm->nominalVoltageTriV : $norm->nominalVoltageMonoV;
        $mainCurrentA = $isThreePhase
            ? $designApparentVa / (sqrt(3.0) * $voltageV)
            : $designApparentVa / $voltageV;

        $mainBreakerA = IecCableTables::nextStandardBreaker($mainCurrentA);
        $estimatedModules = (int) ceil(($circuitsCount * 2 + 8) * (1.0 + max(0.0, $reservePct) / 100.0));

        $issues->addAssumption('PANEL_BOARD_DIVERSITY', sprintf('Foisonnement ks=%.2f, réserve d\'extension %.0f%%, cos φ=%.2f (%s).', $diversityFactor, $reservePct, $pf, $norm->code));

        return new EngineResult(
            moduleType: 'standalone_panel_board',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: ['design_power_kw' => 'kW', 'design_apparent_kva' => 'kVA', 'main_current_a' => 'A'],
            outputs: [
                'demand_power_kw' => round($demandW / 1000.0, 2),
                'design_power_kw' => round($designPowerW / 1000.0, 2),
                'design_apparent_kva' => round($designApparentVa / 1000.0, 2),
                'main_current_a' => round($mainCurrentA, 2),
                'recommended_main_breaker_a' => $mainBreakerA,
                'estimated_din_modules' => $estimatedModules,
            ],
            summaryMetrics: ['design_apparent_kva' => round($designApparentVa / 1000.0, 2), 'recommended_main_breaker_a' => $mainBreakerA],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [[
                'code' => 'PANEL_MAIN_INCOMER',
                'name' => 'Dimensionnement tableau & disjoncteur général',
                'expression' => 'S_dim = (P_inst × ks × (1 + r)) / cos φ ; I_général = S_dim / (√3·U ou U)',
                'variables' => 'P_inst [W], ks [-], r (réserve), cos φ [-], U [V]',
                'validity_conditions' => 'Charge équilibrée en triphasé ; prévoir minimum 20 % de modules libres en coffret.',
                'limits' => 'Vérifier la sélectivité amont/aval et le pouvoir de coupure Icu selon le transformateur amont.',
                'standard_ref' => 'IEC 60364-1 / IEC 61439-3',
            ]],
        );
    }

    /** @param array<string, mixed> $params */
    private function calcEarthingRcd(array $params, NormProfileData $norm, IssueCollection $issues): EngineResult
    {
        $system = strtoupper((string) ($params['earthing_system'] ?? 'TT'));
        $measuredOhm = isset($params['measured_resistance_ohm']) && $params['measured_resistance_ohm'] !== '' ? (float) $params['measured_resistance_ohm'] : null;
        $soilRho = isset($params['soil_resistivity_ohm_m']) && $params['soil_resistivity_ohm_m'] !== '' ? (float) $params['soil_resistivity_ohm_m'] : null;
        $rodLengthM = max(0.5, (float) ($params['rod_length_m'] ?? 2.0));
        $rodCount = max(1, (int) ($params['rod_count'] ?? 2));
        $rcdMa = (float) ($params['rcd_sensitivity_ma'] ?? 30.0);
        $wetLocation = (bool) ($params['wet_location'] ?? false);
        $hasElectronicLoads = (bool) ($params['has_inverter_or_vfd'] ?? true);

        $ulV = $wetLocation ? 25.0 : $norm->earthTouchVoltageLimitV;
        if ($measuredOhm !== null && $measuredOhm > 0) {
            $rtOhm = $measuredOhm;
            $source = 'Mesurée sur site';
        } elseif ($soilRho !== null && $soilRho > 0) {
            $coupling = $rodCount > 1 ? 1.15 : 1.0;
            $rtOhm = (($soilRho / $rodLengthM) / $rodCount) * $coupling;
            $source = 'Estimée (piquets verticaux)';
            $issues->addAssumption('EARTHING_EST', 'Estimation préliminaire Rt ≈ (ρ/L)/n × k_couplage — mesure tellurométrique obligatoire sur site.');
        } else {
            $issues->addMissingData('MISSING_EARTH_INPUT', 'Renseignez la résistance mesurée (Ω) ou la résistivité du sol (Ω·m).');

            return $this->emptyResult('standalone_earthing_rcd', $params, $issues, []);
        }

        $idnA = max(0.01, $rcdMa / 1000.0);
        $ucV = $rtOhm * $idnA;
        $maxRtOhm = $ulV / $idnA;
        $compliant = true;

        if ($system === 'TT' && $ucV > $ulV) {
            $compliant = false;
            $issues->addError('TT_TOUCH_VOLTAGE_EXCEEDED', sprintf('Régime TT non conforme : Uc = %.1f V > UL (%.0f V). Réduire Rt ≤ %.1f Ω ou abaisser IΔn.', $ucV, $ulV, $maxRtOhm));
        } elseif ($rtOhm > 100.0) {
            $issues->addWarning('HIGH_RT', sprintf('Résistance de terre élevée (%.1f Ω) : viser ≤ 100 Ω (≤ 10 Ω pour parafoudre/tertiaire).', $rtOhm));
        }

        $rcdType = $hasElectronicLoads
            ? 'DDR Type A minimum (Type B si onduleur sans séparation galvanique ou variateur triphasé)'
            : 'DDR Type AC ou A';

        return new EngineResult(
            moduleType: 'standalone_earthing_rcd',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: ['effective_resistance_ohm' => 'Ω', 'touch_voltage_v' => 'V', 'max_allowed_resistance_ohm' => 'Ω'],
            outputs: [
                'earthing_system' => $system,
                'source' => $source,
                'effective_resistance_ohm' => round($rtOhm, 2),
                'rcd_sensitivity_ma' => $rcdMa,
                'touch_voltage_v' => round($ucV, 2),
                'touch_voltage_limit_v' => $ulV,
                'max_allowed_resistance_ohm' => round($maxRtOhm, 1),
                'recommended_rcd_type' => $rcdType,
                'is_compliant' => $compliant,
            ],
            summaryMetrics: ['effective_resistance_ohm' => round($rtOhm, 2), 'is_compliant' => $compliant],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [[
                'code' => 'IEC_60364_4_41_TT',
                'name' => 'Condition de sécurité contact indirect (Régime TT)',
                'expression' => 'Uc = Rt × IΔn ≤ UL (50 V sec / 25 V humide)',
                'variables' => 'Rt [Ω], IΔn [A], UL [V]',
                'validity_conditions' => 'Schéma de liaison à la terre TT (IEC 60364-4-41).',
                'limits' => 'La mesure tellurométrique après réalisation reste obligatoire ; en TN, vérifier l\'impédance de boucle Zs.',
                'standard_ref' => 'IEC 60364-4-41',
            ]],
        );
    }

    /** @param array<string, mixed> $params */
    private function calcSurgeProtection(array $params, NormProfileData $norm, IssueCollection $issues): EngineResult
    {
        $ngFlashDensity = (float) ($params['keraunic_ng'] ?? 4.0);
        $hasLightningRod = (bool) ($params['has_lightning_rod'] ?? false);
        $overheadFeed = (bool) ($params['overhead_supply'] ?? true);
        $pvCableLengthM = (float) ($params['pv_cable_length_m'] ?? 20.0);
        $criticalSite = (bool) ($params['critical_equipment'] ?? false);

        $acSpdRequired = $hasLightningRod || ($overheadFeed && $ngFlashDensity >= 2.5) || $criticalSite;
        $acSpdType = $hasLightningRod ? 'Type 1+2 (Iimp ≥ 12,5 kA/pôle)' : 'Type 2 (In ≥ 5 kA, Imax ≥ 20–40 kA)';
        $dcSpdRequired = $hasLightningRod || $ngFlashDensity >= 2.5 || $pvCableLengthM > 10.0;
        $dcSpdCount = $pvCableLengthM > 10.0 ? 2 : 1;

        $issues->addAssumption('SPD_BASIS', sprintf('Évaluation indicative basée sur IEC 62305 / UTE C 15-712-1 (Ng = %.1f impacts/km²/an, longueur liaison PV = %.0f m).', $ngFlashDensity, $pvCableLengthM));
        if ($hasLightningRod) {
            $issues->addWarning('LIGHTNING_ROD_PRESENT', 'Présence d\'un paratonnerre : parafoudre Type 1+2 obligatoire en tête AC et DC, vérifier la distance de séparation s.');
        }

        return new EngineResult(
            moduleType: 'standalone_surge_protection',
            status: $issues->resolveStatus(),
            inputs: $params,
            units: ['keraunic_ng' => 'impacts/km²/an'],
            outputs: [
                'ac_spd_required' => $acSpdRequired,
                'ac_spd_recommendation' => $acSpdRequired ? $acSpdType : 'Optionnel (recommandé en zone orageuse ou présence onduleur)',
                'dc_spd_required' => $dcSpdRequired,
                'dc_spd_recommendation' => $dcSpdRequired
                    ? sprintf('Parafoudre DC PV %s (Ucpv ≥ 1,1 × Voc_froid) — %d unité(s) (onduleur%s)', $hasLightningRod ? 'Type 1+2' : 'Type 2', $dcSpdCount, $dcSpdCount > 1 ? ' + coffret PV' : '')
                    : 'Optionnel',
                'max_earth_resistance_target_ohm' => 10.0,
            ],
            summaryMetrics: ['ac_spd_required' => $acSpdRequired, 'dc_spd_required' => $dcSpdRequired],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [[
                'code' => 'SPD_PV_RULE',
                'name' => 'Critères indicatifs de protection contre les surtensions (SPD)',
                'expression' => 'Ucpv ≥ 1,1 × Voc_froid ; 2e SPD DC recommandé si L_PV > 10 m ; Rt ≤ 10 Ω',
                'variables' => 'Ng [impacts/km²/an], L_PV [m], Voc_froid [V]',
                'validity_conditions' => 'Installations BT et PV exposées aux surtensions atmosphériques.',
                'limits' => 'Ne remplace pas une analyse de risque foudre complète selon IEC 62305-2.',
                'standard_ref' => 'IEC 61643-32 / IEC 62305-2',
            ]],
        );
    }

    /**
     * @param  array<string, mixed>  $params
     * @param  array<int, array<string, string>>  $formulas
     */
    private function emptyResult(string $moduleType, array $params, IssueCollection $issues, array $formulas): EngineResult
    {
        return new EngineResult(
            moduleType: $moduleType,
            status: $issues->resolveStatus(hasBlockingMissing: true),
            inputs: $params,
            units: [],
            outputs: [],
            summaryMetrics: [],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: $formulas,
        );
    }

    /** @return array<int, array<string, string>> */
    private function dcFormulas(): array
    {
        return [
            [
                'code' => 'DC_OHM_POWER',
                'name' => 'Loi d\'Ohm, puissance & énergie DC',
                'expression' => 'U = R × I ; P = U × I ; E = P × t',
                'variables' => 'U [V], I [A], R [Ω], P [W], t [h], E [Wh]',
                'validity_conditions' => 'Régime continu établi, charge résistive ou puissance équivalente.',
                'limits' => 'Ne tient pas compte des transitoires inductifs à la coupure.',
                'standard_ref' => 'Loi physique (IEC 60364-5-52 pour le câble)',
            ],
            [
                'code' => 'DC_VDROP_IEC',
                'name' => 'Chute de tension et section DC',
                'expression' => 'ΔU = 2 × I × L × (ρ / S) ; Ib ≤ In ≤ Iz = Iz0 × kT × kg',
                'variables' => 'I [A], L [m], ρ [Ω·mm²/m], S [mm²]',
                'validity_conditions' => 'Conducteurs aller-retour identiques, température de service selon isolant.',
                'limits' => 'Vérifier le pouvoir de coupure DC (arc continu) des protections.',
                'standard_ref' => 'IEC 60364-5-52',
            ],
        ];
    }

    /** @return array<int, array<string, string>> */
    private function acFormulas(bool $isThreePhase): array
    {
        return [
            [
                'code' => $isThreePhase ? 'AC_3P_POWER' : 'AC_1P_POWER',
                'name' => $isThreePhase ? 'Puissances & courant AC triphasé' : 'Puissances & courant AC monophasé',
                'expression' => $isThreePhase
                    ? 'P = √3·U·I·cos φ ; S = √3·U·I ; Q = √3·U·I·sin φ'
                    : 'P = U·I·cos φ ; S = U·I ; Q = U·I·sin φ',
                'variables' => 'U [V], I [A], cos φ [-], P [W], S [VA], Q [var]',
                'validity_conditions' => $isThreePhase ? 'Régime sinusoïdal équilibré.' : 'Régime sinusoïdal établi.',
                'limits' => 'En présence d\'harmoniques importants (THD > 15 %), prévoir un déclassement neutre/câble.',
                'standard_ref' => 'IEC 60364-5-52',
            ],
            [
                'code' => $isThreePhase ? 'AC_3P_VDROP' : 'AC_1P_VDROP',
                'name' => 'Chute de tension AC avec réactance',
                'expression' => $isThreePhase
                    ? 'ΔU = √3 · Ib · L · ((ρ/S)·cos φ + X·sin φ)'
                    : 'ΔU = 2 · Ib · L · ((ρ/S)·cos φ + X·sin φ)',
                'variables' => 'Ib [A], L [m], ρ [Ω·mm²/m], S [mm²], X = 0,08 mΩ/m',
                'validity_conditions' => 'Câbles BT multiconducteurs.',
                'limits' => 'Valider selon la fiche constructeur du câble et le mode de pose exact.',
                'standard_ref' => 'IEC 60364-5-52',
            ],
        ];
    }
}
