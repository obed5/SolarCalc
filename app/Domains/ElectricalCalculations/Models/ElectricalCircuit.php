<?php

declare(strict_types=1);

namespace App\Domains\ElectricalCalculations\Models;

use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ElectricalCircuit extends Model
{
    protected $fillable = [
        'building_id',
        'board_id',
        'code',
        'name',
        'circuit_type',
        'phase_assignment',
        'voltage_v',
        'power_w',
        'power_factor',
        'length_m',
        'conductor_material',
        'insulation_type',
        'installation_method',
        'ambient_temp_c',
        'grouping_circuits_count',
        'cable_equipment_id',
        'protection_equipment_id',
        'calculated_section_mm2',
        'calculated_current_a',
        'calculated_vdrop_pct',
        'calculated_icc_ka',
        'last_calculation_run_id',
    ];

    protected function casts(): array
    {
        return [
            'voltage_v' => 'float',
            'power_w' => 'float',
            'power_factor' => 'float',
            'length_m' => 'float',
            'ambient_temp_c' => 'float',
            'grouping_circuits_count' => 'integer',
            'calculated_section_mm2' => 'float',
            'calculated_current_a' => 'float',
            'calculated_vdrop_pct' => 'float',
            'calculated_icc_ka' => 'float',
        ];
    }

    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }

    public function board(): BelongsTo
    {
        return $this->belongsTo(ElectricalBoard::class, 'board_id');
    }

    public function cableEquipment(): BelongsTo
    {
        return $this->belongsTo(EquipmentItem::class, 'cable_equipment_id');
    }

    public function protectionEquipment(): BelongsTo
    {
        return $this->belongsTo(EquipmentItem::class, 'protection_equipment_id');
    }
}
