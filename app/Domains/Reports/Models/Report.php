<?php

declare(strict_types=1);

namespace App\Domains\Reports\Models;

use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Report extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'uuid',
        'organization_id',
        'project_id',
        'building_id',
        'quotation_id',
        'report_type',
        'included_sections_json',
        'source_run_ids_json',
        'file_path',
        'file_size_bytes',
        'engine_version',
        'generated_by',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'included_sections_json' => 'array',
            'source_run_ids_json' => 'array',
            'file_size_bytes' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $r): void {
            if (empty($r->uuid)) {
                $r->uuid = (string) Str::uuid();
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

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function generator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by');
    }
}
