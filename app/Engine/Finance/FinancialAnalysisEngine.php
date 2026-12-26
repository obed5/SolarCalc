<?php

declare(strict_types=1);

namespace App\Engine\Finance;

use App\Engine\Finance\DTO\FinancialAnalysisInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

/**
 * Analyse de rentabilité unique de SolarCalc (étude, devis, mode rapide, rapports).
 *
 * Méthode : flux de trésorerie annuels sur N années. Chaque année, le solaire évite le coût
 * de l'énergie qu'il fournit (réseau et/ou gazole, au prorata des heures d'alimentation de la
 * situation de référence), diminué de l'entretien et des remplacements d'onduleur / batteries.
 * Aucune valeur n'est arrondie avant la restitution.
 */
final class FinancialAnalysisEngine
{
    public const MODULE_TYPE = 'financial_analysis';

    private const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    public function calculate(FinancialAnalysisInput $input): EngineResult
    {
        $issues = new IssueCollection;
        $blocking = false;

        if ($input->dailyConsumptionWh === null || $input->dailyConsumptionWh <= 0) {
            $issues->addMissingData('MISSING_CONSUMPTION', 'Consommation journalière du site manquante : lancez le bilan énergétique ou saisissez une consommation.');
            $blocking = true;
        }
        if ($input->investmentCost === null || $input->investmentCost <= 0) {
            $issues->addMissingData('MISSING_INVESTMENT', 'Montant de l\'investissement (total TTC du devis, pose comprise) manquant.');
            $blocking = true;
        }
        if ($input->analysisYears < 1 || $input->analysisYears > 40) {
            $issues->addError('INVALID_ANALYSIS_PERIOD', 'La durée d\'analyse doit être comprise entre 1 et 40 ans.');
            $blocking = true;
        }
        if ($input->solarCoveragePct <= 0 || $input->solarCoveragePct > 100) {
            $issues->addError('INVALID_COVERAGE', 'La part de la consommation couverte par le solaire doit être comprise entre 1 % et 100 %.');
            $blocking = true;
        }
        if ($input->gridAvailabilityHoursPerDay < 0 || $input->gridAvailabilityHoursPerDay > 24) {
            $issues->addError('INVALID_GRID_HOURS', 'Les heures de disponibilité du réseau doivent être comprises entre 0 et 24 h/jour.');
            $blocking = true;
        }
        if ($input->hasGenerator && ($input->fuelPricePerLiter === null || $input->fuelPricePerLiter <= 0)) {
            $issues->addMissingData('MISSING_FUEL_PRICE', 'Prix du litre de gazole manquant alors qu\'un groupe électrogène est déclaré.');
            $blocking = true;
        }
        if ($input->hasGenerator && $input->generatorKwhPerLiter <= 0) {
            $issues->addError('INVALID_GENERATOR_YIELD', 'Le rendement du groupe électrogène (kWh par litre) doit être strictement positif.');
            $blocking = true;
        }

        if ($blocking) {
            return $this->result($input, $issues->resolveStatus(hasBlockingMissing: true), [], [], $issues);
        }

        $years = $input->analysisYears;
        $r = $input->discountRatePct / 100.0;
        $energyEsc = $input->energyPriceEscalationPct / 100.0;
        $maintEsc = $input->maintenanceEscalationPct / 100.0;
        $degradation = $input->panelDegradationPctPerYear / 100.0;
        $coverage = $input->solarCoveragePct / 100.0;

        $annualConsumptionKwh = ($input->dailyConsumptionWh * 365.0) / 1000.0;
        $targetSolarKwh = $annualConsumptionKwh * $coverage;

        // --- Situation de référence -------------------------------------------------------
        $hasGrid = $input->gridTariffPerKwh !== null && $input->gridTariffPerKwh > 0 && $input->gridAvailabilityHoursPerDay > 0;
        $gridShare = $hasGrid ? $input->gridAvailabilityHoursPerDay / 24.0 : 0.0;
        $outageShare = 1.0 - $gridShare;
        $generatorShare = $input->hasGenerator ? $outageShare : 0.0;
        $unservedShare = $outageShare - $generatorShare;

        $gridCostPerKwh = $hasGrid ? (float) $input->gridTariffPerKwh : 0.0;
        $generatorCostPerKwh = $input->hasGenerator ? ((float) $input->fuelPricePerLiter / $input->generatorKwhPerLiter) : 0.0;

        $baselineGridKwh = $annualConsumptionKwh * $gridShare;
        $baselineGeneratorKwh = $annualConsumptionKwh * $generatorShare;
        $baselineLiters = $input->hasGenerator ? $baselineGeneratorKwh / $input->generatorKwhPerLiter : 0.0;
        $baselineGridCost = $baselineGridKwh * $gridCostPerKwh;
        $baselineGeneratorCost = $baselineGeneratorKwh * $generatorCostPerKwh;
        $baselineAnnualCost = $baselineGridCost + $baselineGeneratorCost;

        // Coût évité par kWh solaire (moyenne pondérée sur toute l'énergie consommée, part non desservie = 0)
        $avoidedCostPerKwh = $gridShare * $gridCostPerKwh + $generatorShare * $generatorCostPerKwh;
        $avoidedEmissionKgPerKwh = $gridShare * ($input->gridEmissionKgPerKwh ?? 0.0)
            + $generatorShare * ($input->hasGenerator ? $input->dieselEmissionKgPerLiter / $input->generatorKwhPerLiter : 0.0);

        if ($baselineAnnualCost <= 0) {
            $issues->addWarning('NO_BASELINE_COST', 'Aucun coût de référence (ni tarif réseau, ni groupe électrogène) : les économies ne peuvent pas être chiffrées. Renseignez le tarif du kWh et/ou le prix du gazole.');
        }
        if ($unservedShare > 0.0001) {
            $issues->addAssumption('UNSERVED_ENERGY_NOT_VALUED', sprintf(
                '%.0f %% de la consommation tombe pendant des coupures sans groupe : cette énergie, désormais fournie par le solaire, n\'est pas valorisée dans les économies (hypothèse prudente).',
                $unservedShare * 100.0
            ));
        }
        if ($input->gridEmissionKgPerKwh === null && $hasGrid) {
            $issues->addAssumption('GRID_EMISSION_FACTOR_MISSING', 'Facteur d\'émission du réseau non renseigné : seul le CO₂ du gazole évité est compté.');
        }

        // Production solaire disponible pour couvrir le besoin (borne haute = production PV estimée)
        $productionYear1 = $input->annualPvProductionKwh !== null && $input->annualPvProductionKwh > 0
            ? (float) $input->annualPvProductionKwh
            : null;
        if ($productionYear1 !== null && $productionYear1 < $targetSolarKwh) {
            $issues->addWarning('PV_PRODUCTION_BELOW_TARGET', sprintf(
                'Production PV estimée (%.0f kWh/an) inférieure à l\'énergie solaire visée (%.0f kWh/an) : les économies sont limitées à la production.',
                $productionYear1,
                $targetSolarKwh
            ));
        }

        // Mois par mois quand c'est connu : l'excédent d'un mois ensoleillé ne couvre pas un mois plus sombre.
        $monthly = $productionYear1 !== null && $input->monthlyPvProductionKwh !== null && count($input->monthlyPvProductionKwh) === 12
            ? array_values($input->monthlyPvProductionKwh)
            : null;
        $usableKwh = static function (float $factor) use ($monthly, $productionYear1, $targetSolarKwh, $input): float {
            if ($monthly === null) {
                return min($targetSolarKwh, $productionYear1 * $factor);
            }
            $usable = 0.0;
            foreach ($monthly as $m => $kwh) {
                $usable += min($input->dailyConsumptionWh * self::DAYS_PER_MONTH[$m] / 1000.0, (float) $kwh * $factor);
            }

            return min($targetSolarKwh, $usable);
        };
        if ($monthly !== null) {
            $issues->addAssumption('MONTHLY_SURPLUS_NOT_VALUED', 'Production comparée à la consommation mois par mois : l\'énergie produite en trop n\'est pas comptée comme une économie.');
        }

        // --- Flux de trésorerie annuels ----------------------------------------------------
        $investment = (float) $input->investmentCost;
        $cashflows = [];
        $cumulative = -$investment;
        $npv = -$investment;
        $totalSavings = 0.0;
        $totalCosts = 0.0;
        $totalSolarKwh = 0.0;
        $totalCo2Kg = 0.0;
        $discountedCosts = 0.0;
        $discountedEnergy = 0.0;
        $netFlows = [];

        for ($y = 1; $y <= $years; $y++) {
            $degradationFactor = (1.0 - $degradation) ** ($y - 1);
            $solarKwh = $productionYear1 !== null
                ? $usableKwh($degradationFactor)
                : $targetSolarKwh * $degradationFactor;

            $savings = $solarKwh * $avoidedCostPerKwh * ((1.0 + $energyEsc) ** ($y - 1));
            $maintenance = $input->annualMaintenanceCost * ((1.0 + $maintEsc) ** ($y - 1));

            $replacements = 0.0;
            $replacementLabels = [];
            if ($input->inverterReplacementCost !== null && $input->inverterReplacementCost > 0
                && $input->inverterLifetimeYears > 0 && $y % $input->inverterLifetimeYears === 0 && $y < $years) {
                $replacements += $input->inverterReplacementCost;
                $replacementLabels[] = 'onduleur';
            }
            if ($input->batteryReplacementCost !== null && $input->batteryReplacementCost > 0
                && $input->batteryLifetimeYears > 0 && $y % $input->batteryLifetimeYears === 0 && $y < $years) {
                $replacements += $input->batteryReplacementCost;
                $replacementLabels[] = 'batteries';
            }

            $costs = $maintenance + $replacements;
            $net = $savings - $costs;
            $cumulative += $net;
            $discount = (1.0 + $r) ** $y;
            $npv += $net / $discount;
            $discountedCosts += $costs / $discount;
            $discountedEnergy += $solarKwh / $discount;

            $co2 = $solarKwh * $avoidedEmissionKgPerKwh;
            $totalSavings += $savings;
            $totalCosts += $costs;
            $totalSolarKwh += $solarKwh;
            $totalCo2Kg += $co2;
            $netFlows[] = $net;

            $cashflows[] = [
                'year' => $y,
                'solar_kwh' => round($solarKwh, 1),
                'savings' => round($savings, 2),
                'maintenance' => round($maintenance, 2),
                'replacements' => round($replacements, 2),
                'replacement_items' => $replacementLabels,
                'net' => round($net, 2),
                'cumulative' => round($cumulative, 2),
            ];
        }

        $paybackYears = $this->paybackYears($investment, $netFlows);
        $irr = $this->irr($investment, $netFlows);
        $year1Net = $netFlows[0] ?? 0.0;
        $netGain = $totalSavings - $totalCosts - $investment;
        $lcoe = $discountedEnergy > 0 ? ($investment + $discountedCosts) / $discountedEnergy : null;

        if ($paybackYears === null && $baselineAnnualCost > 0) {
            $issues->addWarning('NO_PAYBACK_WITHIN_PERIOD', sprintf('L\'investissement n\'est pas remboursé sur la période d\'analyse de %d ans.', $years));
        }
        if ($year1Net <= 0 && $baselineAnnualCost > 0) {
            $issues->addWarning('NEGATIVE_FIRST_YEAR', 'Les économies de la première année ne couvrent pas les frais d\'entretien.');
        }
        if ($input->batteryReplacementCost === null && $input->batteryLifetimeYears < $years) {
            $issues->addAssumption('BATTERY_REPLACEMENT_NOT_COSTED', 'Coût de remplacement des batteries non renseigné : non compté dans les flux.');
        }
        if ($input->inverterReplacementCost === null && $input->inverterLifetimeYears < $years) {
            $issues->addAssumption('INVERTER_REPLACEMENT_NOT_COSTED', 'Coût de remplacement de l\'onduleur non renseigné : non compté dans les flux.');
        }

        $issues->addAssumption('ESCALATION', sprintf(
            'Hausse annuelle du prix de l\'énergie %.1f %%, de l\'entretien %.1f %% ; dégradation des panneaux %.2f %%/an ; actualisation %.1f %%.',
            $input->energyPriceEscalationPct,
            $input->maintenanceEscalationPct,
            $input->panelDegradationPctPerYear,
            $input->discountRatePct
        ));
        if ($input->hasGenerator) {
            $issues->addAssumption('GENERATOR_YIELD', sprintf('Groupe électrogène : %.2f kWh par litre de gazole (à vérifier sur la fiche du groupe ; typiquement 2,5 à 3,5 kWh/L en charge nominale).', $input->generatorKwhPerLiter));
        }

        $outputs = [
            'currency' => $input->currency,
            'annual_consumption_kwh' => round($annualConsumptionKwh, 1),
            'target_solar_kwh' => round($targetSolarKwh, 1),
            'grid_share_pct' => round($gridShare * 100.0, 1),
            'generator_share_pct' => round($generatorShare * 100.0, 1),
            'unserved_share_pct' => round($unservedShare * 100.0, 1),
            'baseline_grid_kwh' => round($baselineGridKwh, 1),
            'baseline_generator_kwh' => round($baselineGeneratorKwh, 1),
            'baseline_generator_liters' => round($baselineLiters, 1),
            'baseline_grid_cost' => round($baselineGridCost, 2),
            'baseline_generator_cost' => round($baselineGeneratorCost, 2),
            'baseline_annual_cost' => round($baselineAnnualCost, 2),
            'generator_cost_per_kwh' => round($generatorCostPerKwh, 4),
            'avoided_cost_per_kwh' => round($avoidedCostPerKwh, 4),
            'investment' => round($investment, 2),
            'year1_savings' => round($cashflows[0]['savings'] ?? 0.0, 2),
            'year1_net_savings' => round($year1Net, 2),
            'simple_payback_years' => $year1Net > 0 ? round($investment / $year1Net, 2) : null,
            'payback_years' => $paybackYears !== null ? round($paybackYears, 2) : null,
            'npv' => round($npv, 2),
            'irr_pct' => $irr !== null ? round($irr * 100.0, 2) : null,
            'lcoe_per_kwh' => $lcoe !== null ? round($lcoe, 4) : null,
            'total_savings' => round($totalSavings, 2),
            'total_costs' => round($totalCosts, 2),
            'net_gain' => round($netGain, 2),
            'roi_pct' => round(($netGain / $investment) * 100.0, 1),
            'total_solar_kwh' => round($totalSolarKwh, 0),
            'co2_avoided_year1_kg' => round(($cashflows[0]['solar_kwh'] ?? 0.0) * $avoidedEmissionKgPerKwh, 1),
            'co2_avoided_total_t' => round($totalCo2Kg / 1000.0, 2),
            'analysis_years' => $years,
            'cashflows' => $cashflows,
        ];

        $summary = [
            'payback_years' => $outputs['payback_years'],
            'year1_net_savings' => $outputs['year1_net_savings'],
            'net_gain' => $outputs['net_gain'],
            'npv' => $outputs['npv'],
            'irr_pct' => $outputs['irr_pct'],
            'currency' => $input->currency,
        ];

        return $this->result($input, $issues->resolveStatus(), $outputs, $summary, $issues);
    }

    /**
     * Année (fractionnaire) à partir de laquelle le cumul devient et reste positif.
     *
     * @param  array<int, float>  $netFlows
     */
    private function paybackYears(float $investment, array $netFlows): ?float
    {
        $cumulative = -$investment;
        $crossing = null;

        foreach ($netFlows as $i => $net) {
            $previous = $cumulative;
            $cumulative += $net;
            if ($previous < 0 && $cumulative >= 0) {
                $crossing = $i + ($net > 0 ? (-$previous / $net) : 1.0);
            } elseif ($cumulative < 0) {
                $crossing = null;
            }
        }

        return $crossing;
    }

    /**
     * Taux de rentabilité interne par dichotomie (null si pas de changement de signe).
     *
     * @param  array<int, float>  $netFlows
     */
    private function irr(float $investment, array $netFlows): ?float
    {
        $npvAt = static function (float $rate) use ($investment, $netFlows): float {
            $v = -$investment;
            foreach ($netFlows as $i => $net) {
                $v += $net / ((1.0 + $rate) ** ($i + 1));
            }

            return $v;
        };

        $low = -0.99;
        $high = 10.0;
        $fLow = $npvAt($low);
        $fHigh = $npvAt($high);
        if ($fLow * $fHigh > 0) {
            return null;
        }

        for ($k = 0; $k < 200; $k++) {
            $mid = ($low + $high) / 2.0;
            $fMid = $npvAt($mid);
            if (abs($fMid) < 1e-7) {
                return $mid;
            }
            if ($fLow * $fMid < 0) {
                $high = $mid;
            } else {
                $low = $mid;
                $fLow = $fMid;
            }
        }

        return ($low + $high) / 2.0;
    }

    /**
     * @param  array<string, mixed>  $outputs
     * @param  array<string, mixed>  $summary
     */
    private function result(FinancialAnalysisInput $input, string $status, array $outputs, array $summary, IssueCollection $issues): EngineResult
    {
        $c = $input->currency;

        return new EngineResult(
            moduleType: self::MODULE_TYPE,
            status: $status,
            inputs: [
                'daily_consumption_wh' => $input->dailyConsumptionWh,
                'investment_cost' => $input->investmentCost,
                'currency' => $c,
                'solar_coverage_pct' => $input->solarCoveragePct,
                'annual_pv_production_kwh' => $input->annualPvProductionKwh,
                'monthly_pv_production_kwh' => $input->monthlyPvProductionKwh,
                'grid_tariff_per_kwh' => $input->gridTariffPerKwh,
                'grid_availability_hours_per_day' => $input->gridAvailabilityHoursPerDay,
                'has_generator' => $input->hasGenerator,
                'fuel_price_per_liter' => $input->fuelPricePerLiter,
                'generator_kwh_per_liter' => $input->generatorKwhPerLiter,
                'annual_maintenance_cost' => $input->annualMaintenanceCost,
                'energy_price_escalation_pct' => $input->energyPriceEscalationPct,
                'maintenance_escalation_pct' => $input->maintenanceEscalationPct,
                'discount_rate_pct' => $input->discountRatePct,
                'analysis_years' => $input->analysisYears,
                'panel_degradation_pct_per_year' => $input->panelDegradationPctPerYear,
                'inverter_replacement_cost' => $input->inverterReplacementCost,
                'inverter_lifetime_years' => $input->inverterLifetimeYears,
                'battery_replacement_cost' => $input->batteryReplacementCost,
                'battery_lifetime_years' => $input->batteryLifetimeYears,
                'grid_emission_kg_per_kwh' => $input->gridEmissionKgPerKwh,
                'diesel_emission_kg_per_liter' => $input->dieselEmissionKgPerLiter,
            ],
            units: [
                'annual_consumption_kwh' => 'kWh/an',
                'baseline_annual_cost' => "{$c}/an",
                'baseline_generator_liters' => 'L/an',
                'year1_net_savings' => "{$c}/an",
                'payback_years' => 'ans',
                'simple_payback_years' => 'ans',
                'npv' => $c,
                'irr_pct' => '%',
                'lcoe_per_kwh' => "{$c}/kWh",
                'net_gain' => $c,
                'co2_avoided_year1_kg' => 'kg/an',
                'co2_avoided_total_t' => 't',
            ],
            outputs: $outputs,
            summaryMetrics: $summary,
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'FIN_BASELINE',
                    'name' => 'Coût actuel de l\'énergie (situation de référence)',
                    'expression' => 'C_réf = E_an × (h_réseau/24 × t_kWh + h_groupe/24 × p_gazole / k_groupe)',
                    'variables' => 'E_an [kWh/an], h_réseau [h/j], t_kWh ['.$c.'/kWh], p_gazole ['.$c.'/L], k_groupe [kWh/L]',
                    'validity_conditions' => 'Consommation répartie uniformément sur la journée ; coupures sans groupe non valorisées.',
                    'limits' => 'Ne modélise ni les tranches tarifaires, ni les frais fixes d\'abonnement, ni l\'usure du groupe.',
                    'standard_ref' => 'Méthode des flux de trésorerie actualisés',
                ],
                [
                    'code' => 'FIN_CASHFLOW',
                    'name' => 'Flux annuel net et cumul',
                    'expression' => 'F_a = E_sol,a × c_évité × (1+i_é)^(a-1) − M × (1+i_m)^(a-1) − R_a ; E_sol,a = min(E_visée, P_PV × (1−d)^(a-1)), limitée chaque mois à la consommation si la production mensuelle est connue',
                    'variables' => 'c_évité ['.$c.'/kWh], i_é, i_m [-], M ['.$c.'/an], R_a remplacements ['.$c.'], d dégradation [-]',
                    'validity_conditions' => 'Prix constants hors hausse annuelle déclarée.',
                    'limits' => 'Pas de fiscalité, de subvention, ni de valeur résiduelle en fin de période.',
                    'standard_ref' => 'Méthode des flux de trésorerie actualisés',
                ],
                [
                    'code' => 'FIN_INDICATORS',
                    'name' => 'Indicateurs : retour, VAN, TRI, coût du kWh solaire',
                    'expression' => 'VAN = −I + Σ F_a/(1+r)^a ; TRI : VAN(TRI) = 0 ; LCOE = (I + Σ (M_a+R_a)/(1+r)^a) / Σ E_sol,a/(1+r)^a',
                    'variables' => 'I investissement ['.$c.'], r taux d\'actualisation [-]',
                    'validity_conditions' => 'Retour = première année à partir de laquelle le cumul reste positif (remplacements compris).',
                    'limits' => 'Estimation indicative : ne constitue pas une offre ferme ni un conseil financier.',
                    'standard_ref' => 'IEA / IRENA — LCOE',
                ],
            ],
        );
    }
}
