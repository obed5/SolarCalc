<?php

declare(strict_types=1);

namespace App\Domains\Buildings\Models;

use App\Domains\ElectricalCalculations\Models\ElectricalBoard;
use App\Domains\ElectricalCalculations\Models\ElectricalCircuit;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\EnergyConsumption\Models\Appliance;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Models\CalculationRun;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Building extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'project_id',
        'code',
        'name',
        'usage_type',
        'system_type',
        'phase_type',
        'nominal_voltage_v',
        'frequency_hz',
        'earthing_system',
        'roof_area_m2',
        'roof_azimuth_deg',
        'roof_tilt_deg',
        'shading_loss_pct',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'nominal_voltage_v' => 'float',
            'frequency_hz' => 'integer',
            'roof_area_m2' => 'float',
            'roof_azimuth_deg' => 'float',
            'roof_tilt_deg' => 'float',
            'shading_loss_pct' => 'float',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $building): void {
            if (empty($building->uuid)) {
                $building->uuid = (string) Str::uuid();
            }
        });
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function appliances(): HasMany
    {
        return $this->hasMany(Appliance::class);
    }

    public function calculationRuns(): HasMany
    {
        return $this->hasMany(CalculationRun::class);
    }

    public function electricalBoards(): HasMany
    {
        return $this->hasMany(ElectricalBoard::class);
    }

    public function electricalCircuits(): HasMany
    {
        return $this->hasMany(ElectricalCircuit::class);
    }

    public function diagrams(): HasMany
    {
        return $this->hasMany(Diagram::class);
    }
}
