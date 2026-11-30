<?php

declare(strict_types=1);

namespace App\Engine\Compatibility\DTO;

final readonly class CompatibilityInput
{
    public function __construct(
        // Panel specs
        public ?float $panelWp,
        public ?float $panelVocV,
        public ?float $panelVmppV,
        public ?float $panelIscA,
        public ?float $panelImppA,
        public ?float $panelTempCoeffVocPctPerC,
        public ?float $panelTempCoeffVmppPctPerC,
        public ?float $panelNoctC,
        public ?float $panelMaxSeriesFuseA,
        // String topology
        public int $panelsPerString,
        public int $stringsPerMppt,
        public int $usedMpptCount,
        // Site temperatures
        public ?float $siteTempMinC,
        public ?float $siteTempMaxC,
        // Inverter specs
        public ?float $inverterRatedAcW,
        public ?float $inverterSurgeW,
        public ?string $inverterPhaseType,
        public ?float $inverterMaxPvPowerW,
        public ?float $inverterMaxDcVoltageV,
        public ?float $inverterMpptMinV,
        public ?float $inverterMpptMaxV,
        public ?float $inverterMpptMaxCurrentA,
        public ?float $inverterMpptMaxIscA,
        public ?int $inverterMpptTrackers,
        public ?float $inverterBatteryVoltageV = null,
        public ?float $inverterMaxChargeCurrentA = null,
        public ?float $inverterMaxDischargeCurrentA = null,
        // Building & load context
        public ?string $buildingPhaseType = null,
        public ?float $buildingDemandPowerW = null,
        public ?float $buildingPeakPowerW = null,
        // Battery / BMS context
        public ?float $batteryBusVoltageV = null,
        public ?float $batteryBmsMaxChargeA = null,
        public ?float $batteryBmsMaxDischargeA = null,
        public ?string $batteryBmsProtocol = null,
        public ?string $inverterBmsProtocols = null,
    ) {}
}
