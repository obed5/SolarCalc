<?php

declare(strict_types=1);

namespace App\Domains\ElectricalDesign\Models;

use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Diagram extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'organization_id',
        'project_id',
        'building_id',
        'title',
        'diagram_type',
        'standard_code',
        'current_version_number',
        'underlay_file_path',
        'underlay_original_name',
        'underlay_mime_type',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'current_version_number' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $diagram): void {
            if (empty($diagram->uuid)) {
                $diagram->uuid = (string) Str::uuid();
            }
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

    public function versions(): HasMany
    {
        return $this->hasMany(DiagramVersion::class)->orderByDesc('version_number');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
