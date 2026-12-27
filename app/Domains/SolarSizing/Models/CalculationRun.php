<?php

declare(strict_types=1);

namespace App\Domains\SolarSizing\Models;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Engine\Standards\StandardsLibrary;
use App\Models\User;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class CalculationRun extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'uuid',
        'organization_id',
        'project_id',
        'building_id',
        'module_type',
        'version_number',
        'is_current',
        'engine_version',
        'norm_profile_id',
        'norm_profile_snapshot_json',
        'status',
        'inputs_json',
        'units_json',
        'formulas_json',
        'assumptions_json',
        'missing_data_json',
        'warnings_json',
        'errors_json',
        'outputs_json',
        'summary_metrics_json',
        'parent_run_ids_json',
        'created_by',
        'created_at',
    ];

    protected $appends = ['standards'];

    protected function casts(): array
    {
        return [
            'version_number' => 'integer',
            'is_current' => 'boolean',
            'norm_profile_snapshot_json' => 'array',
            'inputs_json' => 'array',
            'units_json' => 'array',
            'formulas_json' => 'array',
            'assumptions_json' => 'array',
            'missing_data_json' => 'array',
            'warnings_json' => 'array',
            'errors_json' => 'array',
            'outputs_json' => 'array',
            'summary_metrics_json' => 'array',
            'parent_run_ids_json' => 'array',
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $run): void {
            if (empty($run->uuid)) {
                $run->uuid = (string) Str::uuid();
            }
        });
    }

    /** Normes figées au moment du calcul ; pour un calcul plus ancien, celles du livre actuel. */
    protected function standards(): Attribute
    {
        return Attribute::get(function (): array {
            $snapshot = json_decode((string) ($this->attributes['norm_profile_snapshot_json'] ?? ''), true) ?: [];

            return $snapshot['standards'] ?? StandardsLibrary::forModule($this->attributes['module_type'] ?? null, $snapshot['code'] ?? null);
        });
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }

    public function normProfile(): BelongsTo
    {
        return $this->belongsTo(NormProfile::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
