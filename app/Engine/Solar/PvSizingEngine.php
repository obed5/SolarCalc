<?php

declare(strict_types=1);

namespace App\Engine\Solar;

use App\Engine\Solar\DTO\PvSizingInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

final class PvSizingEngine
{
    public function calculate(PvSizingInput $input): EngineResult
    {
        $issues = new IssueCollection;
        $blocking = false;

        if ($input->dailyEnergyWh === null || $input->dailyEnergyWh <= 0) {
            $issues->addMissingData('MISSING_DAILY_ENERGY', 'Consommation quotidienne manquante ou nulle. Réalisez le bilan énergétique ou renseignez l\'énergie cible.');
            $blocking = true;
        }
        if ($input->hspHoursPerDay === null || $input->hspHoursPerDay <= 0) {
            $issues->addMissingData('MISSING_HSP', 'HSP (Heures Soleil Plein) non renseignée. Indiquez la valeur du site et sa source (PVGIS, NASA POWER, station météo).');
            $blocking = true;
        } elseif (empty(trim((string) $input->solarDataSource))) {
            $issues->addWarning('MISSING_SOLAR_SOURCE', 'La source des données d\'irradiance (HSP) n\'est pas renseignée. Documentez la source pour la traçabilité de l\'étude.');
        }
        if ($input->panelPowerWp === null || $input->panelPowerWp <= 0) {
            $issues->addMissingData('MISSING_PANEL_POWER', 'Puissance crête STC du panneau PV manquante. Sélectionnez un panneau dans le catalogue.');
            $blocking = true;
        }

        if ($blocking) {
            return new EngineResult(
                moduleType: 'pv_sizing',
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

        if ($input->overridePr !== null) {
            $pr = $input->overridePr;
            $issues->addAssumption('PR_MANUAL_OVERRIDE', sprintf('Performance Ratio (PR) saisi manuellement à %.3f.', $pr));
        } else {
            $pr = (1.0 - $input->temperatureLossPct / 100.0)
                * (1.0 - $input->soilingLossPct / 100.0)
                * (1.0 - $input->shadingLossPct / 100.0)
                * (1.0 - $input->mismatchLossPct / 100.0)
                * (1.0 - $input->dcCableLossPct / 100.0)
                * ($input->inverterEfficiencyPct / 100.0)
                * ($input->batteryPathEfficiencyPct / 100.0)
                * $input->orientationFactor;

            $issues->addAssumption(
                'PR_COMPOSITE',
                sprintf(
                    'PR calculé par décomposition des pertes (temp. %.1f%%, salissure %.1f%%, ombrage %.1f%%, mismatch %.1f%%, câbles DC %.1f%%, rend. onduleur %.1f%%, rend. stockage %.1f%%, facteur orientation %.2f) = %.3f.',
                    $input->temperatureLossPct,
                    $input->soilingLossPct,
                    $input->shadingLossPct,
                    $input->mismatchLossPct,
                    $input->dcCableLossPct,
                    $input->inverterEfficiencyPct,
                    $input->batteryPathEfficiencyPct,
                    $input->orientationFactor,
                    $pr
                )
            );
        }

        if ($pr <= 0.20 || $pr > 0.95) {
            $issues->addWarning('PR_OUT_OF_TYPICAL_RANGE', sprintf('Le Performance Ratio (%.3f) est hors de la plage usuelle [0.55 - 0.88]. Vérifiez les pertes saisies.', $pr));
        }
        if ($pr <= 0) {
            $issues->addError('INVALID_PR', 'Performance Ratio nul ou négatif : impossible de dimensionner le champ PV.');

            return new EngineResult(
                moduleType: 'pv_sizing',
                status: $issues->resolveStatus(),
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

        $targetDailyWh = $input->dailyEnergyWh * ($input->coverageTargetPct / 100.0);
        $requiredPvWp = $targetDailyWh / ($input->hspHoursPerDay * $pr);
        $panelCount = (int) ceil($requiredPvWp / $input->panelPowerWp);
        $installedPvWp = $panelCount * $input->panelPowerWp;

        $estimatedDailyProdWh = $installedPvWp * $input->hspHoursPerDay * $pr;
        $estimatedMonthlyProdKwh = ($estimatedDailyProdWh * 30.4375) / 1000.0;
        $estimatedAnnualProdKwh = ($estimatedDailyProdWh * 365.0) / 1000.0;
        $monthlyProdKwh = null;
        if ($input->monthlyHsp !== null && count($input->monthlyHsp) === 12) {
            // Dimensionnement sur la HSP retenue (mois le plus faible), production sur l'ensoleillement réel de chaque mois.
            $monthlyProdKwh = array_map(
                static fn (float $hsp, int $days): float => $installedPvWp * $hsp * $days * $pr / 1000.0,
                array_map(floatval(...), array_values($input->monthlyHsp)),
                self::DAYS_PER_MONTH
            );
            $estimatedAnnualProdKwh = array_sum($monthlyProdKwh);
            $estimatedMonthlyProdKwh = $estimatedAnnualProdKwh / 12.0;
            $issues->addAssumption('ANNUAL_PRODUCTION_MONTHLY_HSP', sprintf(
                'Panneaux dimensionnés avec une HSP de %s h/j ; production annuelle calculée avec les HSP mensuelles du site (moyenne %s h/j).',
                number_format($input->hspHoursPerDay, 2, ',', ' '),
                number_format($estimatedAnnualProdKwh * 1000.0 / ($installedPvWp * $pr * 365.0), 2, ',', ' ')
            ));
        }
        $actualCoveragePct = ($estimatedDailyProdWh / $input->dailyEnergyWh) * 100.0;

        $requiredAreaM2 = null;
        if ($input->panelAreaM2 !== null && $input->panelAreaM2 > 0) {
            $requiredAreaM2Raw = $panelCount * $input->panelAreaM2;
            $requiredAreaM2 = round($requiredAreaM2Raw, 2);
            if ($input->roofAreaM2 !== null && $input->roofAreaM2 > 0 && $requiredAreaM2Raw > $input->roofAreaM2) {
                $issues->addError(
                    'ROOF_AREA_EXCEEDED',
                    sprintf('Surface requise par les panneaux (%.1f m²) supérieure à la surface toiture disponible (%.1f m²).', $requiredAreaM2Raw, $input->roofAreaM2),
                    ['required_m2' => $requiredAreaM2, 'available_m2' => $input->roofAreaM2]
                );
            }
        } else {
            $issues->addMissingData('MISSING_PANEL_AREA', 'Surface unitaire du panneau absente de la fiche technique : contrôle de surface toiture non effectué.');
        }

        $totalWeightKg = ($input->panelWeightKg !== null && $input->panelWeightKg > 0)
            ? round($panelCount * $input->panelWeightKg, 1)
            : null;

        if ($input->shadingLossPct >= 15.0) {
            $issues->addWarning('HIGH_SHADING', sprintf('Pertes par ombrage élevées (%.1f%%). Une étude d\'ombrage 3D ou l\'usage d\'optimiseurs / micro-onduleurs est recommandé.', $input->shadingLossPct));
        }

        $outputs = [
            'target_daily_energy_wh' => round($targetDailyWh, 2),
            'performance_ratio' => round($pr, 4),
            'required_pv_wp' => round($requiredPvWp, 2),
            'required_pv_kwp' => round($requiredPvWp / 1000.0, 3),
            'panel_count' => $panelCount,
            'installed_pv_wp' => round($installedPvWp, 2),
            'installed_pv_kwp' => round($installedPvWp / 1000.0, 3),
            'estimated_daily_production_wh' => round($estimatedDailyProdWh, 2),
            'estimated_daily_production_kwh' => round($estimatedDailyProdWh / 1000.0, 3),
            'estimated_monthly_production_kwh' => round($estimatedMonthlyProdKwh, 2),
            'estimated_annual_production_kwh' => round($estimatedAnnualProdKwh, 2),
            'monthly_production_kwh' => $monthlyProdKwh !== null ? array_map(static fn (float $v): float => round($v, 2), $monthlyProdKwh) : null,
            'coverage_pct' => round($actualCoveragePct, 1),
            'required_area_m2' => $requiredAreaM2,
            'total_weight_kg' => $totalWeightKg,
            'azimuth_deg' => $input->azimuthDeg,
            'tilt_deg' => $input->tiltDeg,
            'losses_breakdown_pct' => [
                'temperature' => $input->temperatureLossPct,
                'soiling' => $input->soilingLossPct,
                'shading' => $input->shadingLossPct,
                'mismatch' => $input->mismatchLossPct,
                'dc_cables' => $input->dcCableLossPct,
                'inverter' => round(100.0 - $input->inverterEfficiencyPct, 2),
                'battery_path' => round(100.0 - $input->batteryPathEfficiencyPct, 2),
            ],
        ];

        return new EngineResult(
            moduleType: 'pv_sizing',
            status: $issues->resolveStatus(),
            inputs: [
                'daily_energy_wh' => $input->dailyEnergyWh,
                'hsp_hours_per_day' => $input->hspHoursPerDay,
                'monthly_hsp' => $input->monthlyHsp,
                'solar_data_source' => $input->solarDataSource,
                'panel_power_wp' => $input->panelPowerWp,
                'azimuth_deg' => $input->azimuthDeg,
                'tilt_deg' => $input->tiltDeg,
                'shading_loss_pct' => $input->shadingLossPct,
                'coverage_target_pct' => $input->coverageTargetPct,
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: [
                'installed_pv_kwp' => $outputs['installed_pv_kwp'],
                'panel_count' => $panelCount,
                'performance_ratio' => $outputs['performance_ratio'],
                'annual_production_kwh' => $outputs['estimated_annual_production_kwh'],
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'PV_REQUIRED_POWER',
                    'name' => 'Puissance crête PV nécessaire',
                    'expression' => 'P_PV = (E_jour × c_couverture) / (HSP × PR) ; N_panneaux = ⌈P_PV / P_panneau⌉',
                    'variables' => 'E_jour [Wh/j], HSP [h/j], PR [-], P_panneau [Wc]',
                    'validity_conditions' => 'HSP > 0 issue d\'une source météorologique identifiée ; 0,20 < PR ≤ 0,95.',
                    'limits' => 'Moyenne annuelle ; compléter par simulation horaire 8 760 h et étude d\'ombrage 3D si masques proches.',
                    'standard_ref' => 'IEC 61724-1 (ratio de performance)',
                ],
            ],
        );
    }

    private const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'required_pv_kwp' => 'kWc',
            'installed_pv_kwp' => 'kWc',
            'estimated_daily_production_kwh' => 'kWh/j',
            'estimated_annual_production_kwh' => 'kWh/an',
            'required_area_m2' => 'm²',
            'total_weight_kg' => 'kg',
        ];
    }
}
