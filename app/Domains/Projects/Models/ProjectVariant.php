<?php

declare(strict_types=1);

namespace App\Domains\Projects\Models;

use App\Domains\Administration\Models\Organization;
use App\Domains\Buildings\Models\Building;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class ProjectVariant extends Model
{
    protected $fillable = [
        'uuid',
        'organization_id',
        'project_id',
        'building_id',
        'code',
        'name',
        'description',
        'is_baseline',
        'parameters_json',
        'snapshot_metrics_json',
        'source_run_ids_json',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_baseline' => 'boolean',
            'parameters_json' => 'array',
            'snapshot_metrics_json' => 'array',
            'source_run_ids_json' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $variant): void {
            if (empty($variant->uuid)) {
                $variant->uuid = (string) Str::uuid();
            }
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
