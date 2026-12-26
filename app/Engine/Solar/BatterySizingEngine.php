<?php

declare(strict_types=1);

namespace App\Engine\Solar;

use App\Engine\Solar\DTO\BatterySizingInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

final class BatterySizingEngine
{
    /** Écart admis entre la tension nominale du bus et celle du parc (LFP « 48 V » = 51,2 V, soit +6,7 %). */
    public const BUS_VOLTAGE_TOLERANCE = 0.08;

    /**
     * Nombre de modules en série pour atteindre le bus, ou null si aucune association ne convient.
     * L'écart porte sur la tension totale du parc : 1 × 51,2 V, 2 × 25,6 V et 4 × 12,8 V donnent
     * tous 51,2 V et conviennent à un bus 48 V.
     */
    public static function seriesCount(float $busVoltageV, float $unitVoltageV): ?int
    {
        if ($busVoltageV <= 0 || $unitVoltageV <= 0) {
            return null;
        }
        $series = (int) round($busVoltageV / $unitVoltageV);

        return $series >= 1 && abs($series * $unitVoltageV - $busVoltageV) / $busVoltageV <= self::BUS_VOLTAGE_TOLERANCE
            ? $series
            : null;
    }

    public function calculate(BatterySizingInput $input): EngineResult
    {
        $issues = new IssueCollection();
        $blocking = false;

        if ($input->dailyEnergyWh === null || $input->dailyEnergyWh <= 0) {
            $issues->addMissingData('MISSING_DAILY_ENERGY', 'Énergie quotidienne à secourir manquante.');
            $blocking = true;
        }
        if ($input->busVoltageV <= 0) {
            $issues->addError('INVALID_BUS_VOLTAGE', 'La tension nominale du parc batteries doit être strictement positive.');
            $blocking = true;
        }
        if ($input->dodPct <= 0 || $input->dodPct > 100) {
            $issues->addError('INVALID_DOD', 'La profondeur de décharge (DoD) doit être comprise entre 1% et 100%.');
            $blocking = true;
        }
        if ($input->roundTripEfficiencyPct <= 0 || $input->roundTripEfficiencyPct > 100) {
            $issues->addError('INVALID_BATTERY_EFFICIENCY', 'Le rendement batterie doit être compris entre 1% et 100%.');
            $blocking = true;
        }
        if ($input->autonomyDays <= 0) {
            $issues->addError('INVALID_AUTONOMY', 'Le nombre de jours d\'autonomie doit être supérieur à 0.');
            $blocking = true;
        }

        if ($blocking) {
            return new EngineResult(
                moduleType: 'battery_sizing',
                status: $issues->resolveStatus(hasBlockingMissing: true),
                inputs: (array) $input,
                units: $this->units(),
                outputs: [],
                summaryMetrics: [],
                assumptions: $issues->assumptions(),
                missingData: $issues->missingData(),
                warnings: $issues->warnings(),
                errors: $issues->errors(),
            );
        }

        $dod = $input->dodPct / 100.0;
        $etaBat = $input->roundTripEfficiencyPct / 100.0;
        $etaInv = $input->inverterEfficiencyPct / 100.0;

        if ($input->chemistry && in_array(strtolower($input->chemistry), ['agm', 'gel', 'lead_acid', 'opzv'], true) && $input->dodPct > 55.0) {
            $issues->addWarning('HIGH_DOD_LEAD_ACID', sprintf('DoD de %.0f%% élevé pour une batterie au plomb (%s) : durée de vie fortement réduite (50%% recommandé).', $input->dodPct, $input->chemistry));
        }

        $usableEnergyNeededWh = $input->dailyEnergyWh * $input->autonomyEnergyFraction * $input->autonomyDays;
        $grossEnergyRequiredWh = $usableEnergyNeededWh / ($dod * $etaBat * $etaInv * $input->temperatureDeratingFactor);
        $requiredCapacityAh = $grossEnergyRequiredWh / $input->busVoltageV;

        if ($input->roundTripEfficiencyAssumed) {
            $issues->addAssumption('BATTERY_EFFICIENCY_ASSUMED', sprintf(
                'Rendement non indiqué sur la fiche de la batterie : %s %% supposé. À confirmer avec le fabricant.',
                number_format($input->roundTripEfficiencyPct, 0)
            ));
        }
        $issues->addAssumption(
            'BATTERY_EFFICIENCY_CHAIN',
            sprintf('Dimensionnement incluant DoD %.0f%%, rendement batterie %.1f%%, rendement onduleur %.1f%% et facteur température %.2f.', $input->dodPct, $input->roundTripEfficiencyPct, $input->inverterEfficiencyPct, $input->temperatureDeratingFactor)
        );

        $seriesCount = null;
        $parallelStrings = null;
        $totalModules = null;
        $installedEnergyWh = $grossEnergyRequiredWh;
        $installedCapacityAh = $requiredCapacityAh;
        $maxChargeCurrentBankA = null;
        $maxDischargeCurrentBankA = null;
        $maxChargePowerW = null;
        $maxDischargePowerW = null;
        $actualAutonomyDays = $input->autonomyDays;

        if ($input->unitVoltageV !== null && $input->unitVoltageV > 0 && $input->unitCapacityAh !== null && $input->unitCapacityAh > 0) {
            $nearestSeries = self::seriesCount($input->busVoltageV, $input->unitVoltageV);

            if ($nearestSeries === null) {
                $issues->addError(
                    'BUS_UNIT_VOLTAGE_MISMATCH',
                    sprintf('La tension bus (%.1f V) n\'est pas un multiple cohérent de la tension module batterie (%.1f V).', $input->busVoltageV, $input->unitVoltageV)
                );
            } else {
                $seriesCount = $nearestSeries;
                $parallelStrings = (int) ceil($requiredCapacityAh / $input->unitCapacityAh);
                $totalModules = $seriesCount * $parallelStrings;
                $installedCapacityAh = $parallelStrings * $input->unitCapacityAh;
                $installedEnergyWh = $installedCapacityAh * ($seriesCount * $input->unitVoltageV);
                $actualAutonomyDays = ($installedEnergyWh * $dod * $etaBat * $etaInv * $input->temperatureDeratingFactor)
                    / max(1.0, $input->dailyEnergyWh * $input->autonomyEnergyFraction);

                if ($parallelStrings > 4) {
                    $issues->addWarning('MANY_PARALLEL_BATTERY_STRINGS', "{$parallelStrings} branches batteries en parallèle : utiliser des jeux de barres symétriques et vérifier la limite BMS de mise en parallèle.");
                }

                if ($input->unitMaxChargeCurrentA !== null && $input->unitMaxChargeCurrentA > 0) {
                    $maxChargeCurrentBankA = $parallelStrings * $input->unitMaxChargeCurrentA;
                    $maxChargePowerW = $maxChargeCurrentBankA * $input->busVoltageV;
                } else {
                    $issues->addMissingData('MISSING_BMS_CHARGE_LIMIT', 'Courant maximal de charge BMS non renseigné sur la fiche batterie.');
                }

                if ($input->unitMaxDischargeCurrentA !== null && $input->unitMaxDischargeCurrentA > 0) {
                    $maxDischargeCurrentBankA = $parallelStrings * $input->unitMaxDischargeCurrentA;
                    $maxDischargePowerW = $maxDischargeCurrentBankA * $input->busVoltageV;
                } else {
                    $issues->addMissingData('MISSING_BMS_DISCHARGE_LIMIT', 'Courant maximal de décharge BMS non renseigné sur la fiche batterie.');
                }
            }
        } else {
            $issues->addMissingData('MISSING_BATTERY_MODEL', 'Aucun modèle de batterie du catalogue sélectionné : seuls les besoins théoriques (kWh / Ah) sont calculés.');
        }

        // Required load discharge & PV charge current checks
        $requiredDischargeCurrentA = null;
        $estimatedPvChargeCurrentA = null;

        if ($input->maxLoadPowerW !== null && $input->maxLoadPowerW > 0) {
            $minBusVoltage = $input->busVoltageV * 0.90;
            $requiredDischargeCurrentA = $input->maxLoadPowerW / ($etaInv * $minBusVoltage);
            if ($maxDischargeCurrentBankA !== null && $requiredDischargeCurrentA > $maxDischargeCurrentBankA) {
                $issues->addError(
                    'BMS_DISCHARGE_CURRENT_EXCEEDED',
                    sprintf('Courant de décharge requis à pleine charge (%.1f A) supérieur à la limite BMS du parc (%.1f A). Augmentez le nombre de branches parallèles.', $requiredDischargeCurrentA, $maxDischargeCurrentBankA)
                );
            }
        }

        if ($input->installedPvPowerWp !== null && $input->installedPvPowerWp > 0) {
            $estimatedPvChargeCurrentA = ($input->installedPvPowerWp * 0.96) / $input->busVoltageV;
            if ($maxChargeCurrentBankA !== null && $estimatedPvChargeCurrentA > $maxChargeCurrentBankA) {
                $issues->addWarning(
                    'BMS_CHARGE_CURRENT_EXCEEDED',
                    sprintf('Courant de charge PV potentiel (%.1f A) supérieur au courant de charge admissible BMS (%.1f A) : configurer une limitation de courant sur l\'onduleur/MPPT.', $estimatedPvChargeCurrentA, $maxChargeCurrentBankA)
                );
            }
        }

        $cRateDischarge = ($requiredDischargeCurrentA !== null && $installedCapacityAh > 0)
            ? $requiredDischargeCurrentA / $installedCapacityAh
            : null;

        $outputs = [
            'usable_energy_needed_kwh' => round($usableEnergyNeededWh / 1000.0, 3),
            'gross_energy_required_kwh' => round($grossEnergyRequiredWh / 1000.0, 3),
            'required_capacity_ah' => round($requiredCapacityAh, 1),
            'bus_voltage_v' => $input->busVoltageV,
            'series_count' => $seriesCount,
            'parallel_strings' => $parallelStrings,
            'total_modules' => $totalModules,
            'installed_energy_kwh' => round($installedEnergyWh / 1000.0, 3),
            'installed_usable_kwh' => round(($installedEnergyWh * $dod) / 1000.0, 3),
            'installed_capacity_ah' => round($installedCapacityAh, 1),
            'actual_autonomy_days' => round($actualAutonomyDays, 2),
            'required_discharge_current_a' => $requiredDischargeCurrentA !== null ? round($requiredDischargeCurrentA, 1) : null,
            'estimated_pv_charge_current_a' => $estimatedPvChargeCurrentA !== null ? round($estimatedPvChargeCurrentA, 1) : null,
            'bms_max_charge_current_a' => $maxChargeCurrentBankA !== null ? round($maxChargeCurrentBankA, 1) : null,
            'bms_max_discharge_current_a' => $maxDischargeCurrentBankA !== null ? round($maxDischargeCurrentBankA, 1) : null,
            'bms_max_charge_power_kw' => $maxChargePowerW !== null ? round($maxChargePowerW / 1000.0, 2) : null,
            'bms_max_discharge_power_kw' => $maxDischargePowerW !== null ? round($maxDischargePowerW / 1000.0, 2) : null,
            'discharge_c_rate' => $cRateDischarge !== null ? round($cRateDischarge, 3) : null,
        ];

        return new EngineResult(
            moduleType: 'battery_sizing',
            status: $issues->resolveStatus(),
            inputs: [
                'daily_energy_wh' => $input->dailyEnergyWh,
                'autonomy_days' => $input->autonomyDays,
                'bus_voltage_v' => $input->busVoltageV,
                'dod_pct' => $input->dodPct,
                'round_trip_efficiency_pct' => $input->roundTripEfficiencyPct,
                'unit_voltage_v' => $input->unitVoltageV,
                'unit_capacity_ah' => $input->unitCapacityAh,
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: [
                'installed_energy_kwh' => $outputs['installed_energy_kwh'],
                'installed_capacity_ah' => $outputs['installed_capacity_ah'],
                'total_modules' => $totalModules,
                'actual_autonomy_days' => $outputs['actual_autonomy_days'],
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'BAT_CAPACITY_AH',
                    'name' => 'Capacité brute & Ah du parc batteries',
                    'expression' => 'E_brute = (E_jour × f_secours × J_aut) / (DoD × η_RT × η_ond × k_T) ; C_Ah = E_brute / U_bus',
                    'variables' => 'E_jour [Wh/j], J_aut [j], DoD [-], η_RT [-], η_ond [-], U_bus [V]',
                    'validity_conditions' => 'DoD et rendements conformes à la fiche constructeur (LFP ~80-90 %, Plomb ≤ 50 %).',
                    'limits' => 'Ne modélise pas le vieillissement calendaire ni la résistance interne en fin de vie.',
                    'standard_ref' => 'IEC 62619 / IEC 61427',
                ],
            ],
        );
    }

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'gross_energy_required_kwh' => 'kWh',
            'installed_energy_kwh' => 'kWh',
            'required_capacity_ah' => 'Ah',
            'installed_capacity_ah' => 'Ah',
            'actual_autonomy_days' => 'jours',
            'bms_max_discharge_current_a' => 'A',
            'bms_max_charge_current_a' => 'A',
        ];
    }
}
