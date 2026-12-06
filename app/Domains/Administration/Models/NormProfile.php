<?php

declare(strict_types=1);

namespace App\Domains\Administration\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NormProfile extends Model
{
    protected $fillable = [
        'organization_id',
        'code',
        'name',
        'country_code',
        'edition_version',
        'standard_reference',
        'applicability_scope',
        'limits_notes',
        'nominal_voltage_mono_v',
        'nominal_voltage_tri_v',
        'frequency_hz',
        'max_vdrop_dc_pct',
        'max_vdrop_ac_lighting_pct',
        'max_vdrop_ac_other_pct',
        'default_ambient_temp_c',
        'default_min_temp_c',
        'default_max_temp_c',
        'earth_touch_voltage_limit_v',
        'rules_json',
        'is_system',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'nominal_voltage_mono_v' => 'float',
            'nominal_voltage_tri_v' => 'float',
            'frequency_hz' => 'integer',
            'max_vdrop_dc_pct' => 'float',
            'max_vdrop_ac_lighting_pct' => 'float',
            'max_vdrop_ac_other_pct' => 'float',
            'default_ambient_temp_c' => 'float',
            'default_min_temp_c' => 'float',
            'default_max_temp_c' => 'float',
            'earth_touch_voltage_limit_v' => 'float',
            'rules_json' => 'array',
            'is_system' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function scopeVisibleToOrganization(Builder $query, ?int $organizationId): Builder
    {
        return $query->where(function (Builder $q) use ($organizationId): void {
            $q->whereNull('organization_id');
            if ($organizationId !== null) {
                $q->orWhere('organization_id', $organizationId);
            }
        });
    }
}
