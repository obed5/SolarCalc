<?php

declare(strict_types=1);

namespace App\Engine\Energy;

use App\Engine\Energy\DTO\EnergyBalanceInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

final class EnergyBalanceEngine
{
    public function calculate(EnergyBalanceInput $input): EngineResult
    {
        $issues = new IssueCollection();

        if (count($input->appliances) === 0) {
            $issues->addMissingData(
                'NO_APPLIANCES',
                'Aucun appareil enregistré pour ce bâtiment. Ajoutez au moins une charge pour calculer le bilan énergétique.'
            );

            return new EngineResult(
                moduleType: 'energy_balance',
                status: $issues->resolveStatus(hasBlockingMissing: true),
                inputs: ['appliances_count' => 0],
                units: $this->units(),
                outputs: [],
                summaryMetrics: [],
                assumptions: $issues->assumptions(),
                missingData: $issues->missingData(),
                warnings: $issues->warnings(),
                errors: $issues->errors(),
            );
        }

        $totalInstalledW = 0.0;
        $totalActiveDemandW = 0.0;
        $totalApparentDemandVa = 0.0;
        $maxStartupSurgeDeltaW = 0.0;
        $dailyEnergyWh = 0.0;
        $dailyAcWh = 0.0;
        $dailyDcWh = 0.0;
        $criticalDailyWh = 0.0;
        $hourlyPowerW = array_fill(0, 24, 0.0);
        $breakdown = [];
        $usedDefaultProfileCount = 0;

        foreach ($input->appliances as $app) {
            if ($app->ratedPowerW <= 0 || $app->quantity <= 0) {
                $issues->addError(
                    'INVALID_APPLIANCE_POWER',
                    "Puissance ou quantité invalide pour « {$app->name} »."
                );
                continue;
            }
            if ($app->dailyHours < 0 || $app->dailyHours > 24) {
                $issues->addError(
                    'INVALID_DAILY_HOURS',
                    "Durée quotidienne hors bornes [0, 24h] pour « {$app->name} »."
                );
                continue;
            }
            $pf = $app->loadType === 'DC' ? 1.0 : $app->powerFactor;
            if ($pf <= 0 || $pf > 1.0) {
                $issues->addError(
                    'INVALID_POWER_FACTOR',
                    "Facteur de puissance cos(φ) invalide ({$app->powerFactor}) pour « {$app->name} »."
                );
                continue;
            }

            $installedW = $app->ratedPowerW * $app->quantity;
            $activeDemandW = $installedW * $app->utilizationFactor * $app->simultaneityFactor;
            $apparentVa = $activeDemandW / $pf;
            $surgeDeltaW = $app->ratedPowerW * max(0.0, $app->startupFactor - 1.0);
            $energyWh = $installedW * $app->dailyHours * $app->utilizationFactor;

            $totalInstalledW += $installedW;
            $totalActiveDemandW += $activeDemandW;
            $totalApparentDemandVa += $apparentVa;
            $maxStartupSurgeDeltaW = max($maxStartupSurgeDeltaW, $surgeDeltaW);
            $dailyEnergyWh += $energyWh;

            if ($app->loadType === 'DC') {
                $dailyDcWh += $energyWh;
            } else {
                $dailyAcWh += $energyWh;
            }
            if ($app->priority === 'critical') {
                $criticalDailyWh += $energyWh;
            }

            // Build 24h hourly energy distribution so sum(hourlyPowerW[0..23]) == energyWh
            $weights = $this->resolveHourlyWeights($app->hourlyProfile, $app->dailyHours, $usedDefaultProfileCount);
            $weightSum = array_sum($weights);
            if ($weightSum > 0 && $energyWh > 0) {
                for ($h = 0; $h < 24; $h++) {
                    $hourlyPowerW[$h] += $energyWh * ($weights[$h] / $weightSum);
                }
            }

            $breakdown[] = [
                'name' => $app->name,
                'category' => $app->category,
                'load_type' => $app->loadType,
                'priority' => $app->priority,
                'installed_w' => round($installedW, 2),
                'active_demand_w' => round($activeDemandW, 2),
                'apparent_va' => round($apparentVa, 2),
                'daily_wh' => round($energyWh, 2),
            ];
        }

        if ($usedDefaultProfileCount > 0) {
            $issues->addAssumption(
                'UNIFORM_HOURLY_PROFILE',
                "{$usedDefaultProfileCount} appareil(s) sans profil horaire détaillé : répartition uniforme sur 24h appliquée pour la courbe de charge."
            );
        }

        $effectiveActiveDemandW = $totalActiveDemandW * $input->globalSimultaneityFactor;
        $effectiveApparentVa = $totalApparentDemandVa * $input->globalSimultaneityFactor;
        $peakPowerW = max($effectiveActiveDemandW + $maxStartupSurgeDeltaW, max($hourlyPowerW));
        $weightedCosPhi = $effectiveApparentVa > 0 ? min(1.0, $effectiveActiveDemandW / $effectiveApparentVa) : 1.0;

        $dayWh = 0.0;
        $nightWh = 0.0;
        for ($h = 0; $h < 24; $h++) {
            if ($h >= $input->dayStartHour && $h < $input->dayEndHour) {
                $dayWh += $hourlyPowerW[$h];
            } else {
                $nightWh += $hourlyPowerW[$h];
            }
        }

        $monthlyKwh = ($dailyEnergyWh * 30.4375) / 1000.0;
        $annualKwh = ($dailyEnergyWh * 365.0) / 1000.0;

        if ($weightedCosPhi < 0.80) {
            $issues->addWarning(
                'LOW_POWER_FACTOR',
                sprintf('Facteur de puissance global faible (cos φ = %.2f). Une compensation réactive ou un surdimensionnement VA de l\'onduleur est recommandé.', $weightedCosPhi)
            );
        }

        $issues->addAssumption(
            'MONTHLY_ANNUAL_FACTOR',
            'Consommation mensuelle calculée sur 30,4375 jours/mois (365,25/12) et annuelle sur 365 jours/an.'
        );

        $hourlyRounded = array_map(static fn (float $v): float => round($v, 2), $hourlyPowerW);

        $outputs = [
            'installed_power_w' => round($totalInstalledW, 2),
            'active_demand_power_w' => round($effectiveActiveDemandW, 2),
            'apparent_demand_power_va' => round($effectiveApparentVa, 2),
            'peak_startup_power_w' => round($peakPowerW, 2),
            'weighted_power_factor' => round($weightedCosPhi, 3),
            'daily_energy_wh' => round($dailyEnergyWh, 2),
            'daily_energy_kwh' => round($dailyEnergyWh / 1000.0, 3),
            'monthly_energy_kwh' => round($monthlyKwh, 2),
            'annual_energy_kwh' => round($annualKwh, 2),
            'daily_ac_wh' => round($dailyAcWh, 2),
            'daily_dc_wh' => round($dailyDcWh, 2),
            'critical_daily_wh' => round($criticalDailyWh, 2),
            'day_energy_wh' => round($dayWh, 2),
            'night_energy_wh' => round($nightWh, 2),
            'night_share_pct' => $dailyEnergyWh > 0 ? round(($nightWh / $dailyEnergyWh) * 100.0, 2) : 0.0,
            'hourly_profile_w' => $hourlyRounded,
            'breakdown' => $breakdown,
        ];

        $summary = [
            'daily_kwh' => $outputs['daily_energy_kwh'],
            'annual_kwh' => $outputs['annual_energy_kwh'],
            'active_demand_w' => $outputs['active_demand_power_w'],
            'peak_power_w' => $outputs['peak_startup_power_w'],
        ];

        return new EngineResult(
            moduleType: 'energy_balance',
            status: $issues->resolveStatus(),
            inputs: [
                'appliances_count' => count($input->appliances),
                'global_simultaneity_factor' => $input->globalSimultaneityFactor,
                'appliances' => array_map(static fn ($a): array => $a->toArray(), $input->appliances),
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: $summary,
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
        );
    }

    /**
     * @param  array<int, float>|null  $profile
     * @return array<int, float>
     */
    private function resolveHourlyWeights(?array $profile, float $dailyHours, int &$defaultCounter): array
    {
        if (is_array($profile) && count($profile) === 24) {
            $cleaned = array_map(static fn ($v): float => max(0.0, (float) $v), array_values($profile));
            if (array_sum($cleaned) > 0) {
                return $cleaned;
            }
        }

        $defaultCounter++;
        if ($dailyHours <= 0) {
            return array_fill(0, 24, 0.0);
        }

        return array_fill(0, 24, 1.0);
    }

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'installed_power_w' => 'W',
            'active_demand_power_w' => 'W',
            'apparent_demand_power_va' => 'VA',
            'peak_startup_power_w' => 'W',
            'daily_energy_wh' => 'Wh/j',
            'daily_energy_kwh' => 'kWh/j',
            'monthly_energy_kwh' => 'kWh/mois',
            'annual_energy_kwh' => 'kWh/an',
            'hourly_profile_w' => 'W (pas 1h)',
        ];
    }
}
