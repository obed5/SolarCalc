<?php

declare(strict_types=1);

namespace App\Engine\Simulation;

use App\Engine\Simulation\DTO\HourlySimulationInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

final class HourlySimulationEngine
{
    /**
     * Normalized clear-sky bell curve over 24 hours (hours 6..17, sum = 1.000).
     *
     * @var array<int, float>
     */
    private const SOLAR_CURVE_24H = [
        0.000, 0.000, 0.000, 0.000, 0.000, 0.000,
        0.025, 0.060, 0.095, 0.125, 0.145, 0.155,
        0.150, 0.125, 0.075, 0.035, 0.010, 0.000,
        0.000, 0.000, 0.000, 0.000, 0.000, 0.000,
    ];

    /**
     * Tropical/equatorial mild seasonal modulation factors (average = 1.00) used when monthly HSP is not provided.
     *
     * @var array<int, float>
     */
    private const DEFAULT_SEASONAL_MOD = [
        0.96, 1.01, 1.04, 1.02, 0.99, 0.95, 0.94, 0.98, 1.03, 1.05, 1.03, 1.00,
    ];

    private const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    public function simulate(HourlySimulationInput $input): EngineResult
    {
        $issues = new IssueCollection();
        $blocking = false;

        if ($input->installedPvWp === null || $input->installedPvWp <= 0) {
            $issues->addMissingData('MISSING_PV_CAPACITY', 'Puissance PV installée manquante pour la simulation.');
            $blocking = true;
        }
        if ($input->hspHoursPerDay === null || $input->hspHoursPerDay <= 0) {
            $issues->addMissingData('MISSING_HSP', 'HSP du site manquante pour la simulation.');
            $blocking = true;
        }
        if (count($input->hourlyLoadProfileW) !== 24 || array_sum($input->hourlyLoadProfileW) <= 0) {
            $issues->addMissingData('MISSING_LOAD_PROFILE', 'Profil de charge horaire 24 h manquant ou nul. Exécutez d\'abord le bilan énergétique.');
            $blocking = true;
        }

        if ($blocking) {
            return new EngineResult(
                moduleType: 'hourly_simulation',
                status: $issues->resolveStatus(hasBlockingMissing: true),
                inputs: ['horizon' => $input->horizon],
                units: $this->units(),
                outputs: [],
                summaryMetrics: [],
                assumptions: $issues->assumptions(),
                missingData: $issues->missingData(),
                warnings: $issues->warnings(),
                errors: $issues->errors(),
            );
        }

        $isAnnual = $input->horizon === '8760h';
        $totalSteps = $isAnnual ? 8760 : 24;

        $issues->addAssumption(
            'SOLAR_HOURLY_DISTRIBUTION',
            'Irradiance horaire synthétisée à partir d\'une courbe solaire normalisée (6h-17h) calée exactement sur la HSP journalière du site.'
        );
        if ($isAnnual && ($input->monthlyHsp === null || count($input->monthlyHsp) !== 12)) {
            $issues->addAssumption(
                'SEASONAL_MODULATION_ESTIMATE',
                'HSP mensuelles détaillées absentes : modulation saisonnière douce (±5%) appliquée autour de la HSP annuelle sur 8 760 h.'
            );
        } elseif ($isAnnual) {
            $issues->addAssumption('MONTHLY_HSP', 'HSP mensuelles du site appliquées mois par mois sur 8 760 h.');
        } elseif ($input->monthlyHsp !== null) {
            $issues->addAssumption('WORST_MONTH_DAY', sprintf(
                'Journée type du mois le moins ensoleillé (HSP %s h/j).', number_format($input->hspHoursPerDay, 2, ',', ' ')
            ));
        }

        $batCapWh = max(0.0, $input->batteryCapacityWh);
        $minSocPct = max(0.0, min(100.0, 100.0 - $input->batteryDodPct));
        $minEnergyWh = $batCapWh * ($minSocPct / 100.0);
        $etaHalf = sqrt(max(0.1, min(1.0, $input->batteryRoundTripEfficiencyPct / 100.0)));

        $socWh = $batCapWh > 0
            ? max($minEnergyWh, min($batCapWh, $batCapWh * ($input->initialSocPct / 100.0)))
            : 0.0;
        $initialEnergyWh = $socWh;

        $totalPvWh = 0.0;
        $totalLoadWh = 0.0;
        $totalDirectWh = 0.0;
        $totalChargedInWh = 0.0;     // DC energy sent to battery before charge loss
        $totalDischargedOutWh = 0.0; // Usable energy delivered by battery after discharge loss
        $totalBatteryLossesWh = 0.0;
        $totalSurplusWh = 0.0;
        $totalBackupWh = 0.0;
        $totalEnsWh = 0.0;
        $deficitHours = 0;
        $minSocObservedPct = $batCapWh > 0 ? ($socWh / $batCapWh) * 100.0 : 0.0;

        $series24h = [];
        $monthlyAgg = [];
        for ($m = 0; $m < 12; $m++) {
            $monthlyAgg[$m] = [
                'month' => $m + 1,
                'pv_kwh' => 0.0,
                'load_kwh' => 0.0,
                'direct_kwh' => 0.0,
                'backup_kwh' => 0.0,
                'ens_kwh' => 0.0,
                'surplus_kwh' => 0.0,
            ];
        }

        $dayIndex = 0;
        $monthIndex = 0;
        $dayInMonth = 0;

        for ($step = 0; $step < $totalSteps; $step++) {
            $hour = $step % 24;
            if ($step > 0 && $hour === 0) {
                $dayIndex++;
                $dayInMonth++;
                if ($isAnnual && $dayInMonth >= self::DAYS_PER_MONTH[$monthIndex]) {
                    $dayInMonth = 0;
                    $monthIndex = min(11, $monthIndex + 1);
                }
            }

            // Determine HSP for current day
            $dayHsp = $input->hspHoursPerDay;
            if ($isAnnual) {
                if ($input->monthlyHsp !== null && count($input->monthlyHsp) === 12) {
                    $dayHsp = (float) $input->monthlyHsp[$monthIndex];
                } else {
                    $dayHsp = $input->hspHoursPerDay * self::DEFAULT_SEASONAL_MOD[$monthIndex];
                }
            }

            $pvWh = $input->installedPvWp * $dayHsp * $input->performanceRatio * self::SOLAR_CURVE_24H[$hour];
            $loadWh = max(0.0, (float) $input->hourlyLoadProfileW[$hour]);

            $directWh = min($pvWh, $loadWh);
            $netPvWh = $pvWh - $directWh;
            $netDeficitWh = $loadWh - $directWh;

            $chargeInWh = 0.0;
            $dischargeOutWh = 0.0;
            $surplusWh = 0.0;
            $backupWh = 0.0;
            $ensWh = 0.0;

            if ($netPvWh > 0.0) {
                if ($batCapWh > 0.0 && $input->batteryMaxChargePowerW > 0.0) {
                    $roomWh = max(0.0, $batCapWh - $socWh);
                    $maxAccepInWh = $roomWh / $etaHalf;
                    $chargeInWh = min($netPvWh, $input->batteryMaxChargePowerW, $maxAccepInWh);
                    $storedWh = $chargeInWh * $etaHalf;
                    $socWh += $storedWh;
                    $totalBatteryLossesWh += ($chargeInWh - $storedWh);
                }
                $surplusWh = max(0.0, $netPvWh - $chargeInWh);
            } elseif ($netDeficitWh > 0.0) {
                if ($batCapWh > 0.0 && $input->batteryMaxDischargePowerW > 0.0) {
                    $availStoredWh = max(0.0, $socWh - $minEnergyWh);
                    $maxDeliverableWh = $availStoredWh * $etaHalf;
                    $dischargeOutWh = min($netDeficitWh, $input->batteryMaxDischargePowerW, $maxDeliverableWh);
                    $drawnStoredWh = $dischargeOutWh / $etaHalf;
                    $socWh -= $drawnStoredWh;
                    $totalBatteryLossesWh += ($drawnStoredWh - $dischargeOutWh);
                }
                $remainingDeficitWh = max(0.0, $netDeficitWh - $dischargeOutWh);
                if ($remainingDeficitWh > 0.01) {
                    if ($input->hasGridOrGenBackup) {
                        $backupWh = $remainingDeficitWh;
                    } else {
                        $ensWh = $remainingDeficitWh;
                        $deficitHours++;
                    }
                }
            }

            $socPct = $batCapWh > 0.0 ? ($socWh / $batCapWh) * 100.0 : 0.0;
            $minSocObservedPct = min($minSocObservedPct, $socPct);

            $totalPvWh += $pvWh;
            $totalLoadWh += $loadWh;
            $totalDirectWh += $directWh;
            $totalChargedInWh += $chargeInWh;
            $totalDischargedOutWh += $dischargeOutWh;
            $totalSurplusWh += $surplusWh;
            $totalBackupWh += $backupWh;
            $totalEnsWh += $ensWh;

            if (! $isAnnual) {
                $series24h[] = [
                    'hour' => sprintf('%02dh', $hour),
                    'pv_w' => round($pvWh, 1),
                    'load_w' => round($loadWh, 1),
                    'charge_w' => round($chargeInWh, 1),
                    'discharge_w' => round($dischargeOutWh, 1),
                    'surplus_w' => round($surplusWh, 1),
                    'ens_w' => round($ensWh, 1),
                    'backup_w' => round($backupWh, 1),
                    'soc_pct' => round($socPct, 1),
                ];
            } else {
                $monthlyAgg[$monthIndex]['pv_kwh'] += $pvWh / 1000.0;
                $monthlyAgg[$monthIndex]['load_kwh'] += $loadWh / 1000.0;
                $monthlyAgg[$monthIndex]['direct_kwh'] += $directWh / 1000.0;
                $monthlyAgg[$monthIndex]['backup_kwh'] += $backupWh / 1000.0;
                $monthlyAgg[$monthIndex]['ens_kwh'] += $ensWh / 1000.0;
                $monthlyAgg[$monthIndex]['surplus_kwh'] += $surplusWh / 1000.0;
                if ($step < 24) {
                    $series24h[] = [
                        'hour' => sprintf('%02dh', $hour),
                        'pv_w' => round($pvWh, 1),
                        'load_w' => round($loadWh, 1),
                        'charge_w' => round($chargeInWh, 1),
                        'discharge_w' => round($dischargeOutWh, 1),
                        'surplus_w' => round($surplusWh, 1),
                        'ens_w' => round($ensWh, 1),
                        'backup_w' => round($backupWh, 1),
                        'soc_pct' => round($socPct, 1),
                    ];
                }
            }
        }

        // Energy conservation residual check:
        // PV + Backup + ENS - Load - Surplus - BatteryLosses - (finalSoc - initialSoc) == 0
        $deltaSocWh = $socWh - $initialEnergyWh;
        $balanceResidualWh = ($totalPvWh + $totalBackupWh + $totalEnsWh)
            - ($totalLoadWh + $totalSurplusWh + $totalBatteryLossesWh + $deltaSocWh);

        $selfConsumptionPct = $totalPvWh > 0 ? (($totalDirectWh + $totalChargedInWh) / $totalPvWh) * 100.0 : 0.0;
        $autonomyRatePct = $totalLoadWh > 0 ? (($totalDirectWh + $totalDischargedOutWh) / $totalLoadWh) * 100.0 : 0.0;
        $usableBatWh = $batCapWh * ($input->batteryDodPct / 100.0);
        $equivalentCycles = $usableBatWh > 0 ? $totalDischargedOutWh / $usableBatWh : 0.0;
        $avgHourlyLoadW = $totalLoadWh / $totalSteps;
        $effectiveAutonomyHours = ($avgHourlyLoadW > 0 && $usableBatWh > 0)
            ? ($usableBatWh * $etaHalf) / $avgHourlyLoadW
            : 0.0;

        if ($totalEnsWh > 1.0) {
            $issues->addWarning(
                'ENERGY_NOT_SUPPLIED',
                sprintf('Énergie non satisfaite (ENS) détectée : %.2f kWh sur %d heure(s) de déficit. Augmentez la puissance PV ou la capacité batterie.', $totalEnsWh / 1000.0, $deficitHours)
            );
        }
        if ($totalPvWh > 0 && ($totalSurplusWh / $totalPvWh) > 0.35) {
            $issues->addWarning(
                'HIGH_CURTAILMENT',
                sprintf('Surplus PV important (%.1f%% de la production). Envisagez du délestage diurne, de l\'injection réseau ou un ajustement du champ PV.', ($totalSurplusWh / $totalPvWh) * 100.0)
            );
        }

        foreach ($monthlyAgg as $k => $row) {
            $monthlyAgg[$k] = [
                'month' => $row['month'],
                'pv_kwh' => round($row['pv_kwh'], 1),
                'load_kwh' => round($row['load_kwh'], 1),
                'direct_kwh' => round($row['direct_kwh'], 1),
                'backup_kwh' => round($row['backup_kwh'], 1),
                'ens_kwh' => round($row['ens_kwh'], 2),
                'surplus_kwh' => round($row['surplus_kwh'], 1),
            ];
        }

        $outputs = [
            'horizon' => $input->horizon,
            'steps_simulated' => $totalSteps,
            'total_pv_kwh' => round($totalPvWh / 1000.0, 2),
            'total_load_kwh' => round($totalLoadWh / 1000.0, 2),
            'direct_self_consumption_kwh' => round($totalDirectWh / 1000.0, 2),
            'battery_charged_kwh' => round($totalChargedInWh / 1000.0, 2),
            'battery_discharged_kwh' => round($totalDischargedOutWh / 1000.0, 2),
            'battery_losses_kwh' => round($totalBatteryLossesWh / 1000.0, 2),
            'surplus_kwh' => round($totalSurplusWh / 1000.0, 2),
            'backup_kwh' => round($totalBackupWh / 1000.0, 2),
            'ens_kwh' => round($totalEnsWh / 1000.0, 3),
            'deficit_hours' => $deficitHours,
            'self_consumption_pct' => round($selfConsumptionPct, 1),
            'autonomy_rate_pct' => round($autonomyRatePct, 1),
            'effective_autonomy_hours' => round($effectiveAutonomyHours, 1),
            'min_soc_observed_pct' => round($minSocObservedPct, 1),
            'final_soc_pct' => $batCapWh > 0 ? round(($socWh / $batCapWh) * 100.0, 1) : 0.0,
            'equivalent_cycles' => round($equivalentCycles, 2),
            'energy_balance_residual_wh' => round($balanceResidualWh, 4),
            'hourly_series_24h' => $series24h,
            'monthly_summary' => $isAnnual ? $monthlyAgg : [],
        ];

        return new EngineResult(
            moduleType: 'hourly_simulation',
            status: $issues->resolveStatus(),
            inputs: [
                'horizon' => $input->horizon,
                'installed_pv_wp' => $input->installedPvWp,
                'hsp_hours_per_day' => $input->hspHoursPerDay,
                'monthly_hsp' => $isAnnual ? $input->monthlyHsp : null,
                'performance_ratio' => $input->performanceRatio,
                'battery_capacity_wh' => $input->batteryCapacityWh,
                'battery_dod_pct' => $input->batteryDodPct,
                'initial_soc_pct' => $input->initialSocPct,
                'has_grid_or_gen_backup' => $input->hasGridOrGenBackup,
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: [
                'horizon' => $input->horizon,
                'autonomy_rate_pct' => $outputs['autonomy_rate_pct'],
                'self_consumption_pct' => $outputs['self_consumption_pct'],
                'ens_kwh' => $outputs['ens_kwh'],
                'min_soc_observed_pct' => $outputs['min_soc_observed_pct'],
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'SIM_ENERGY_BALANCE',
                    'name' => 'Bilan de conservation d\'énergie horaire',
                    'expression' => 'E_PV + E_secours + ENS − E_charge − E_surplus − Pertes_bat − ΔSOC = 0',
                    'variables' => 'Pas horaire 1 h sur 24 h ou 8 760 h ; η_charge = η_décharge = √η_RT',
                    'validity_conditions' => 'Profil de charge horaire 24 h et courbe d\'irradiance normalisée calée sur HSP.',
                    'limits' => 'Irradiance synthétique (hors séries TMY réelles avec passages nuageux aléatoires).',
                    'standard_ref' => 'IEC 61724-1',
                ],
            ],
        );
    }

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'total_pv_kwh' => 'kWh',
            'total_load_kwh' => 'kWh',
            'ens_kwh' => 'kWh',
            'autonomy_rate_pct' => '%',
            'self_consumption_pct' => '%',
            'effective_autonomy_hours' => 'h',
        ];
    }
}
