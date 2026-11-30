<?php

declare(strict_types=1);

namespace App\Engine\Energy\DTO;

final readonly class EnergyBalanceInput
{
    /**
     * @param  array<int, ApplianceInput>  $appliances
     */
    public function __construct(
        public array $appliances,
        public float $globalSimultaneityFactor = 1.0,
        public int $dayStartHour = 7,
        public int $dayEndHour = 18,
    ) {}
}
