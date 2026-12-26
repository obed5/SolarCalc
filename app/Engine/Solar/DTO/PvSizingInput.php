<?php

declare(strict_types=1);

namespace App\Engine\Solar\DTO;

final readonly class PvSizingInput
{
    /** @param  array<int, float>|null  $monthlyHsp  12 HSP mensuelles (h/j) : production annuelle seulement, jamais le nombre de panneaux */
    public function __construct(
        public ?float $dailyEnergyWh,
        public ?float $hspHoursPerDay,
        public ?string $solarDataSource,
        public ?float $panelPowerWp,
        public ?float $panelAreaM2 = null,
        public ?float $panelWeightKg = null,
        public ?float $roofAreaM2 = null,
        public float $azimuthDeg = 0.0,
        public float $tiltDeg = 12.0,
        public float $shadingLossPct = 0.0,
        public float $soilingLossPct = 3.0,
        public float $temperatureLossPct = 8.0,
        public float $mismatchLossPct = 2.0,
        public float $dcCableLossPct = 2.0,
        public float $inverterEfficiencyPct = 95.0,
        public float $batteryPathEfficiencyPct = 100.0,
        public float $orientationFactor = 1.0,
        public ?float $overridePr = null,
        public float $coverageTargetPct = 100.0,
        public ?array $monthlyHsp = null,
    ) {}
}
