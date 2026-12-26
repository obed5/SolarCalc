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

    /** Catégories du catalogue ; les courants faibles viennent après l'énergie et les fournitures communes. */
    public const CATEGORIES = [
        'pv_panel', 'battery', 'inverter', 'mppt_controller', 'cable', 'protection', 'accessory',
        'camera', 'video_recorder', 'storage_disk', 'network', 'access_control',
        'intrusion_alarm', 'intercom', 'fire_detection', 'telephony', 'tv_distribution',
    ];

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

    /**
     * Rendement aller-retour d'une batterie (%), ou null si la fiche ne l'indique pas.
     * Le formulaire du catalogue l'enregistre sous « efficiency_pct ».
     */
    public function batteryEfficiencyPct(): ?float
    {
        $value = $this->specs_json['round_trip_efficiency_pct'] ?? $this->specs_json['efficiency_pct'] ?? null;

        return is_numeric($value) && $value > 0 && $value <= 100 ? (float) $value : null;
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
