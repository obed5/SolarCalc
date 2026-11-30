<?php

declare(strict_types=1);

namespace App\Engine\Electrical\DTO;

final readonly class CircuitInput
{
    public function __construct(
        public string $code,
        public string $name,
        public string $circuitType,
        public string $phaseAssignment, // L1 | L2 | L3 | L1L2L3 | DC
        public float $voltageV,
        public float $powerW,
        public float $powerFactor,
        public float $lengthM,
        public string $conductorMaterial = 'Cu',
        public string $insulationType = 'XLPE',
        public string $installationMethod = 'C',
        public float $ambientTempC = 30.0,
        public int $groupingCircuitsCount = 1,
        public float $upstreamIccKa = 6.0,
    ) {}
}
