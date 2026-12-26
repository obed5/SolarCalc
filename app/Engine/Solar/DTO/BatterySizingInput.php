<?php

declare(strict_types=1);

namespace App\Engine\Solar\DTO;

final readonly class BatterySizingInput
{
    public function __construct(
        public ?float $dailyEnergyWh,
        public float $autonomyDays,
        public float $busVoltageV,
        public float $dodPct,
        public float $roundTripEfficiencyPct,
        public float $inverterEfficiencyPct = 94.0,
        public float $autonomyEnergyFraction = 1.0,
        public float $temperatureDeratingFactor = 1.0,
        public ?float $unitVoltageV = null,
        public ?float $unitCapacityAh = null,
        public ?float $unitMaxChargeCurrentA = null,
        public ?float $unitMaxDischargeCurrentA = null,
        public ?float $maxLoadPowerW = null,
        public ?float $installedPvPowerWp = null,
        public ?string $chemistry = null,
        /** Rendement absent de la fiche : la valeur transmise est une hypothèse, à signaler. */
        public bool $roundTripEfficiencyAssumed = false,
    ) {}
}
