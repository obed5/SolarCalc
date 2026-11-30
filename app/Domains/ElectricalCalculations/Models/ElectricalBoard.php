<?php

declare(strict_types=1);

namespace App\Domains\ElectricalCalculations\Models;

use App\Domains\Buildings\Models\Building;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ElectricalBoard extends Model
{
    protected $fillable = [
        'building_id',
        'parent_board_id',
        'code',
        'name',
        'supply_type',
        'nominal_voltage_v',
        'upstream_icc_ka',
        'earthing_resistance_ohm',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'nominal_voltage_v' => 'float',
            'upstream_icc_ka' => 'float',
            'earthing_resistance_ohm' => 'float',
        ];
    }

    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }

    public function circuits(): HasMany
    {
        return $this->hasMany(ElectricalCircuit::class, 'board_id');
    }
}
