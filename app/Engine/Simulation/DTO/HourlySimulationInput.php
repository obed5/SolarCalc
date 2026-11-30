<?php

declare(strict_types=1);

namespace App\Engine\Simulation\DTO;

final readonly class HourlySimulationInput
{
    /**
     * @param  array<int, float>  $hourlyLoadProfileW  24-hour load profile in W
     * @param  array<int, float>|null  $monthlyHsp  Optional 12 monthly HSP values (h/day)
     */
    public function __construct(
        public string $horizon, // '24h' | '8760h'
        public ?float $installedPvWp,
        public ?float $hspHoursPerDay,
        public float $performanceRatio,
        public array $hourlyLoadProfileW,
        public float $batteryCapacityWh,
        public float $batteryDodPct,
        public float $batteryRoundTripEfficiencyPct,
        public float $batteryMaxChargePowerW,
        public float $batteryMaxDischargePowerW,
        public float $initialSocPct = 70.0,
        public bool $hasGridOrGenBackup = false,
        public ?array $monthlyHsp = null,
    ) {}
}
