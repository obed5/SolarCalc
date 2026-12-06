<?php

declare(strict_types=1);

namespace App\Engine\Energy\DTO;

final readonly class ApplianceInput
{
    /**
     * @param  array<int, float>|null  $hourlyProfile  Optional 24-element hourly activity weights (0..1)
     */
    public function __construct(
        public string $name,
        public string $category,
        public string $loadType,
        public float $ratedPowerW,
        public float $powerFactor,
        public float $startupFactor,
        public int $quantity,
        public float $dailyHours,
        public float $utilizationFactor = 1.0,
        public float $simultaneityFactor = 1.0,
        public string $priority = 'normal',
        public ?array $hourlyProfile = null,
        public ?float $voltageV = null,
        public ?float $nominalCurrentA = null,
        public int $usageDaysPerWeek = 7,
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'name' => $this->name,
            'category' => $this->category,
            'load_type' => $this->loadType,
            'rated_power_w' => $this->ratedPowerW,
            'voltage_v' => $this->voltageV,
            'nominal_current_a' => $this->nominalCurrentA,
            'power_factor' => $this->powerFactor,
            'startup_factor' => $this->startupFactor,
            'quantity' => $this->quantity,
            'daily_hours' => $this->dailyHours,
            'usage_days_per_week' => $this->usageDaysPerWeek,
            'utilization_factor' => $this->utilizationFactor,
            'simultaneity_factor' => $this->simultaneityFactor,
            'priority' => $this->priority,
            'hourly_profile' => $this->hourlyProfile,
        ];
    }
}
