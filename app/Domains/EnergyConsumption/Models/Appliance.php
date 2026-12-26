<?php

declare(strict_types=1);

namespace App\Domains\EnergyConsumption\Models;

use App\Domains\Buildings\Models\Building;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Appliance extends Model
{
    protected $fillable = [
        'building_id',
        'source_module',
        'name',
        'category',
        'load_type',
        'rated_power_w',
        'voltage_v',
        'nominal_current_a',
        'power_factor',
        'startup_factor',
        'quantity',
        'daily_hours',
        'usage_days_per_week',
        'utilization_factor',
        'simultaneity_factor',
        'priority',
        'hourly_profile_json',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'rated_power_w' => 'float',
            'voltage_v' => 'float',
            'nominal_current_a' => 'float',
            'power_factor' => 'float',
            'startup_factor' => 'float',
            'quantity' => 'integer',
            'daily_hours' => 'float',
            'usage_days_per_week' => 'integer',
            'utilization_factor' => 'float',
            'simultaneity_factor' => 'float',
            'hourly_profile_json' => 'array',
        ];
    }

    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }
}
