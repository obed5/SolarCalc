<?php

declare(strict_types=1);

namespace App\Engine\Electrical\DTO;

final readonly class RoomElectricalInput
{
    /**
     * @param  array<int, array{name: string, type: string, quantity: int, area_m2: float, distance_m: float, sockets: int, lights: int, switches: int, data_outlets: int}>  $rooms
     * @param  array<int, array{name: string, kind: string, quantity: int, power_w: float, distance_m: float, three_phase: bool}>  $loads
     * @param  array<string, int|null>  $equipmentIds  article du catalogue par ligne de matériel
     */
    public function __construct(
        public array $rooms,
        public array $loads = [],
        public bool $threePhase = false,
        public string $socketCircuit = '20',
        public float $lightPointW = 15.0,
        public string $rcdPolicy = 'mixed',
        public string $breakerPoles = '1pn',
        public string $wiring = 'wires',
        public bool $surgeProtection = true,
        public int $rowModules = 13,
        public float $reservePct = 20.0,
        public float $socketDiversityPct = 20.0,
        public float $loadDiversityPct = 70.0,
        public float $ambientTempC = 30.0,
        public int $groupedCircuits = 1,
        public float $metersPerPoint = 4.0,
        public float $cableSlackPct = 10.0,
        public array $equipmentIds = [],
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'rooms' => $this->rooms,
            'loads' => $this->loads,
            'three_phase' => $this->threePhase,
            'socket_circuit' => $this->socketCircuit,
            'light_point_w' => $this->lightPointW,
            'rcd_policy' => $this->rcdPolicy,
            'breaker_poles' => $this->breakerPoles,
            'wiring' => $this->wiring,
            'surge_protection' => $this->surgeProtection,
            'row_modules' => $this->rowModules,
            'reserve_pct' => $this->reservePct,
            'socket_diversity_pct' => $this->socketDiversityPct,
            'load_diversity_pct' => $this->loadDiversityPct,
            'ambient_temp_c' => $this->ambientTempC,
            'grouped_circuits' => $this->groupedCircuits,
            'meters_per_point' => $this->metersPerPoint,
            'cable_slack_pct' => $this->cableSlackPct,
            'equipment_ids' => $this->equipmentIds,
        ];
    }
}
