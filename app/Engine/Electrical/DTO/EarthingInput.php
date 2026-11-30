<?php

declare(strict_types=1);

namespace App\Engine\Electrical\DTO;

final readonly class EarthingInput
{
    public function __construct(
        public string $earthingSystem,          // TT | TN-S | TN-C-S | IT
        public ?float $soilResistivityOhmM,     // ρ (Ω·m)
        public float $rodLengthM = 2.0,
        public int $rodCount = 1,
        public float $rcdSensitivityMa = 30.0,
        public ?float $measuredResistanceOhm = null,
    ) {}
}
