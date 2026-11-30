<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Administration\Models\NormProfile;
use Illuminate\Database\Seeder;

class NormProfileSeeder extends Seeder
{
    public function run(): void
    {
        $profiles = [
            [
                'organization_id' => null,
                'code' => 'IEC-INTL',
                'name' => 'IEC International (60364 / 62548 / 60909)',
                'country_code' => 'ZZ',
                'standard_reference' => 'IEC 60364-5-52, IEC 62548-1, IEC 60909-0',
                'nominal_voltage_mono_v' => 230.00,
                'nominal_voltage_tri_v' => 400.00,
                'frequency_hz' => 50,
                'max_vdrop_dc_pct' => 2.00,
                'max_vdrop_ac_lighting_pct' => 3.00,
                'max_vdrop_ac_other_pct' => 5.00,
                'default_ambient_temp_c' => 30.00,
                'default_min_temp_c' => 5.00,
                'default_max_temp_c' => 40.00,
                'earth_touch_voltage_limit_v' => 50.00,
                'rules_json' => [
                    'pv_string_fuse_min_parallel' => 3,
                    'pv_isc_safety_factor' => 1.25,
                    'phase_imbalance_warn_pct' => 15.0,
                    'dc_ac_ratio_min' => 0.80,
                    'dc_ac_ratio_max' => 1.35,
                ],
                'is_system' => true,
                'is_active' => true,
            ],
            [
                'organization_id' => null,
                'code' => 'CD-IEC',
                'name' => 'RD Congo — Référentiel IEC 60364 / IEC 62548',
                'country_code' => 'CD',
                'standard_reference' => 'IEC 60364-5-52 / IEC 62548 (climat tropical)',
                'nominal_voltage_mono_v' => 220.00,
                'nominal_voltage_tri_v' => 380.00,
                'frequency_hz' => 50,
                'max_vdrop_dc_pct' => 2.00,
                'max_vdrop_ac_lighting_pct' => 3.00,
                'max_vdrop_ac_other_pct' => 5.00,
                'default_ambient_temp_c' => 35.00,
                'default_min_temp_c' => 12.00,
                'default_max_temp_c' => 42.00,
                'earth_touch_voltage_limit_v' => 50.00,
                'rules_json' => [
                    'pv_string_fuse_min_parallel' => 3,
                    'pv_isc_safety_factor' => 1.25,
                    'phase_imbalance_warn_pct' => 15.0,
                    'dc_ac_ratio_min' => 0.80,
                    'dc_ac_ratio_max' => 1.30,
                ],
                'is_system' => true,
                'is_active' => true,
            ],
            [
                'organization_id' => null,
                'code' => 'FR-NFC15100',
                'name' => 'France / Europe — NF C 15-100 & UTE C 15-712-1',
                'country_code' => 'FR',
                'standard_reference' => 'NF C 15-100, UTE C 15-712-1, IEC 60364',
                'nominal_voltage_mono_v' => 230.00,
                'nominal_voltage_tri_v' => 400.00,
                'frequency_hz' => 50,
                'max_vdrop_dc_pct' => 1.00,
                'max_vdrop_ac_lighting_pct' => 3.00,
                'max_vdrop_ac_other_pct' => 5.00,
                'default_ambient_temp_c' => 30.00,
                'default_min_temp_c' => -10.00,
                'default_max_temp_c' => 40.00,
                'earth_touch_voltage_limit_v' => 50.00,
                'rules_json' => [
                    'pv_string_fuse_min_parallel' => 3,
                    'pv_isc_safety_factor' => 1.25,
                    'phase_imbalance_warn_pct' => 15.0,
                    'dc_ac_ratio_min' => 0.80,
                    'dc_ac_ratio_max' => 1.35,
                ],
                'is_system' => true,
                'is_active' => true,
            ],
        ];

        foreach ($profiles as $profile) {
            NormProfile::updateOrCreate(
                ['organization_id' => null, 'code' => $profile['code']],
                $profile
            );
        }
    }
}
