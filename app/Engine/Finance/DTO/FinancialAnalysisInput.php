<?php

declare(strict_types=1);

namespace App\Engine\Finance\DTO;

/**
 * Entrées de l'analyse de rentabilité. Tous les montants sont exprimés dans la même devise ($currency).
 *
 * Situation de référence (sans solaire) : le site est alimenté par le réseau pendant
 * $gridAvailabilityHoursPerDay heures, puis par un groupe électrogène (si $hasGenerator)
 * pendant les coupures. L'énergie non desservie (coupure sans groupe) n'est pas valorisée.
 */
final readonly class FinancialAnalysisInput
{
    /** @param  array<int, float>|null  $monthlyPvProductionKwh  production de janvier à décembre, pour ne pas compter l'excédent d'un mois dans un autre */
    public function __construct(
        public ?float $dailyConsumptionWh,
        public ?float $investmentCost,
        public string $currency = 'USD',
        public float $solarCoveragePct = 100.0,
        public ?float $annualPvProductionKwh = null,
        public ?float $gridTariffPerKwh = null,
        public float $gridAvailabilityHoursPerDay = 24.0,
        public bool $hasGenerator = false,
        public ?float $fuelPricePerLiter = null,
        public float $generatorKwhPerLiter = 3.0,
        public float $annualMaintenanceCost = 0.0,
        public float $energyPriceEscalationPct = 5.0,
        public float $maintenanceEscalationPct = 3.0,
        public float $discountRatePct = 10.0,
        public int $analysisYears = 25,
        public float $panelDegradationPctPerYear = 0.5,
        public ?float $inverterReplacementCost = null,
        public int $inverterLifetimeYears = 10,
        public ?float $batteryReplacementCost = null,
        public int $batteryLifetimeYears = 10,
        public ?float $gridEmissionKgPerKwh = null,
        public float $dieselEmissionKgPerLiter = 2.68,
        public ?array $monthlyPvProductionKwh = null,
    ) {}
}
