<?php

declare(strict_types=1);

namespace App\Engine\Electrical\DTO;

final readonly class ElectricalStudyInput
{
    /**
     * @param  array<int, CircuitInput>  $circuits
     */
    public function __construct(
        public array $circuits,
        public ?EarthingInput $earthing = null,
        public string $buildingPhaseType = 'three_phase',
    ) {}
}
