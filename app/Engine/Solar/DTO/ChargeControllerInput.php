<?php

declare(strict_types=1);

namespace App\Engine\Solar\DTO;

final readonly class ChargeControllerInput
{
    public function __construct(
        public string $controllerType, // 'MPPT' | 'PWM'
        public float $batteryBusVoltageV,
        public ?float $panelPowerWp = null,
        public ?float $panelVocV = null,
        public ?float $panelVmppV = null,
        public ?float $panelIscA = null,
        public ?float $panelImppA = null,
        public ?float $panelTempCoeffVocPctPerC = null,
        public ?float $panelTempCoeffVmppPctPerC = null,
        public ?float $panelNoctC = null,
        public int $panelsPerString = 1,
        public int $parallelStrings = 1,
        public ?float $siteTempMinC = null,
        public ?float $siteTempMaxC = null,
        public ?float $controllerMaxInputVoltageV = null,
        public ?float $controllerMpptMinV = null,
        public ?float $controllerMpptMaxV = null,
        public ?float $controllerMaxChargeCurrentA = null,
        public ?float $controllerMaxPvPowerW = null,
        public ?float $controllerBatteryVoltageV = null,
        public float $controllerEfficiencyPct = 98.0,
        public float $safetyFactor = 1.25,
    ) {}
}
