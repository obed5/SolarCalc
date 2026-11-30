<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Models;

use App\Domains\Administration\Models\Organization;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class EquipmentItem extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'organization_id',
        'category',
        'manufacturer',
        'model',
        'sku',
        'description',
        'datasheet_reference',
        'datasheet_url',
        'datasheet_file_path',
        'source_name',
        'verified_at',
        'is_demo',
        'is_active',
        'unit_price_usd',
        'unit_label',
        'specs_json',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'verified_at' => 'datetime',
            'is_demo' => 'boolean',
            'is_active' => 'boolean',
            'unit_price_usd' => 'float',
            'specs_json' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $item): void {
            if (empty($item->uuid)) {
                $item->uuid = (string) Str::uuid();
            }
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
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
