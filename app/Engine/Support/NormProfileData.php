<?php

declare(strict_types=1);

namespace App\Engine\Support;

final readonly class NormProfileData
{
    public function __construct(
        public string $code = 'IEC-INTL',
        public string $name = 'IEC International',
        public string $standardReference = 'IEC 60364-5-52, IEC 62548-1, IEC 60909-0',
        public float $nominalVoltageMonoV = 230.0,
        public float $nominalVoltageTriV = 400.0,
        public int $frequencyHz = 50,
        public float $maxVdropDcPct = 2.0,
        public float $maxVdropAcLightingPct = 3.0,
        public float $maxVdropAcOtherPct = 5.0,
        public float $defaultAmbientTempC = 30.0,
        public float $defaultMinTempC = 10.0,
        public float $defaultMaxTempC = 40.0,
        public float $earthTouchVoltageLimitV = 50.0,
        public int $pvStringFuseMinParallel = 3,
        public float $pvIscSafetyFactor = 1.25,
        public float $phaseImbalanceWarnPct = 15.0,
        public float $dcAcRatioMin = 0.80,
        public float $dcAcRatioMax = 1.35,
        public string $editionVersion = '2024',
        public string $applicabilityScope = 'Installations BT ≤ 1 000 V AC / ≤ 1 500 V DC et systèmes PV IEC 62548.',
        public string $limitsNotes = 'Ne remplace pas une étude HTA, ATEX, sélectivité dynamique constructeur ni une mesure terrain.',
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'code' => $this->code,
            'name' => $this->name,
            'edition_version' => $this->editionVersion,
            'standard_reference' => $this->standardReference,
            'applicability_scope' => $this->applicabilityScope,
            'limits_notes' => $this->limitsNotes,
            'nominal_voltage_mono_v' => $this->nominalVoltageMonoV,
            'nominal_voltage_tri_v' => $this->nominalVoltageTriV,
            'frequency_hz' => $this->frequencyHz,
            'max_vdrop_dc_pct' => $this->maxVdropDcPct,
            'max_vdrop_ac_lighting_pct' => $this->maxVdropAcLightingPct,
            'max_vdrop_ac_other_pct' => $this->maxVdropAcOtherPct,
            'default_ambient_temp_c' => $this->defaultAmbientTempC,
            'default_min_temp_c' => $this->defaultMinTempC,
            'default_max_temp_c' => $this->defaultMaxTempC,
            'earth_touch_voltage_limit_v' => $this->earthTouchVoltageLimitV,
            'pv_string_fuse_min_parallel' => $this->pvStringFuseMinParallel,
            'pv_isc_safety_factor' => $this->pvIscSafetyFactor,
            'phase_imbalance_warn_pct' => $this->phaseImbalanceWarnPct,
            'dc_ac_ratio_min' => $this->dcAcRatioMin,
            'dc_ac_ratio_max' => $this->dcAcRatioMax,
        ];
    }
}
