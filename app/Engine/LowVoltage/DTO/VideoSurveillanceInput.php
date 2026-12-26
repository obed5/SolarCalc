<?php

declare(strict_types=1);

namespace App\Engine\LowVoltage\DTO;

final readonly class VideoSurveillanceInput
{
    /**
     * @param  array<int, array{name: string, quantity: int, bitrate_mbps: float, hours_per_day: float, power_w: ?float, avg_cable_m: float, max_cable_m: ?float, equipment_item_id: ?int}>  $cameras
     * @param  string  $technology  « ip » (PoE) ou « analog » (coaxial, alimentation 12 V)
     */
    public function __construct(
        public array $cameras,
        public string $technology = 'ip',
        public int $retentionDays = 30,
        public float $storageMarginPct = 10.0,
        public bool $mirrored = false,
        public float $diskSizeTb = 4.0,
        public ?int $recorderChannels = null,
        public ?float $recorderMaxBandwidthMbps = null,
        public ?int $recorderDiskBays = null,
        public ?float $recorderMaxDiskTb = null,
        public ?float $recorderPowerW = null,
        public int $switchPoePorts = 8,
        public ?float $switchPoeBudgetW = null,
        public ?float $switchPowerW = null,
        public float $powerReservePct = 20.0,
        public float $powerSupplyCurrentA = 5.0,
        public float $cableSlackPct = 10.0,
        /** @var array<string, int|null> articles du catalogue choisis : recorder, disk, switch, cable */
        public array $equipmentIds = [],
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'cameras' => $this->cameras,
            'technology' => $this->technology,
            'retention_days' => $this->retentionDays,
            'storage_margin_pct' => $this->storageMarginPct,
            'mirrored' => $this->mirrored,
            'disk_size_tb' => $this->diskSizeTb,
            'recorder_channels' => $this->recorderChannels,
            'recorder_max_bandwidth_mbps' => $this->recorderMaxBandwidthMbps,
            'recorder_disk_bays' => $this->recorderDiskBays,
            'recorder_max_disk_tb' => $this->recorderMaxDiskTb,
            'recorder_power_w' => $this->recorderPowerW,
            'switch_poe_ports' => $this->switchPoePorts,
            'switch_poe_budget_w' => $this->switchPoeBudgetW,
            'switch_power_w' => $this->switchPowerW,
            'power_reserve_pct' => $this->powerReservePct,
            'power_supply_current_a' => $this->powerSupplyCurrentA,
            'cable_slack_pct' => $this->cableSlackPct,
            'equipment_ids' => $this->equipmentIds,
        ];
    }
}
