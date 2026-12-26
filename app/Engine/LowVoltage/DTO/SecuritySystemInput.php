<?php

declare(strict_types=1);

namespace App\Engine\LowVoltage\DTO;

final readonly class SecuritySystemInput
{
    /**
     * @param  array<int, array{name: string, quantity: int, points: int, standby_ma: ?float, alarm_ma: ?float, avg_cable_m: float, equipment_item_id: ?int}>  $devices
     *                                                                                                                                                                   points = entrées, portes ou adresses occupées sur la centrale par unité (0 si aucune)
     */
    public function __construct(
        public string $system,
        public array $devices,
        public ?int $panelCapacity = null,
        public ?float $panelStandbyMa = null,
        public ?float $panelAlarmMa = null,
        public int $supplyVoltageV = 12,
        public float $standbyHours = 12.0,
        public float $alarmMinutes = 15.0,
        public float $batteryUnitAh = 7.0,
        public float $cableSlackPct = 10.0,
        /** @var array<string, int|null> articles du catalogue choisis : panel, battery, cable */
        public array $equipmentIds = [],
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'system' => $this->system,
            'devices' => $this->devices,
            'panel_capacity' => $this->panelCapacity,
            'panel_standby_ma' => $this->panelStandbyMa,
            'panel_alarm_ma' => $this->panelAlarmMa,
            'supply_voltage_v' => $this->supplyVoltageV,
            'standby_hours' => $this->standbyHours,
            'alarm_minutes' => $this->alarmMinutes,
            'battery_unit_ah' => $this->batteryUnitAh,
            'cable_slack_pct' => $this->cableSlackPct,
            'equipment_ids' => $this->equipmentIds,
        ];
    }
}
