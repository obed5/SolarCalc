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
        'name',
        'category',
        'load_type',
        'rated_power_w',
        'power_factor',
        'startup_factor',
        'quantity',
        'daily_hours',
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
            'power_factor' => 'float',
            'startup_factor' => 'float',
            'quantity' => 'integer',
            'daily_hours' => 'float',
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
