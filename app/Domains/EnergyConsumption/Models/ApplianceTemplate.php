<?php

declare(strict_types=1);

namespace App\Domains\EnergyConsumption\Models;

use App\Domains\Administration\Models\Organization;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Appareil type de la bibliothèque : valeurs de départ indicatives, à ajuster à la plaque signalétique.
 * organization_id null = bibliothèque commune (tenue par les administrateurs).
 */
class ApplianceTemplate extends Model
{
    public const CATEGORIES = ['lighting', 'cooling', 'it_office', 'motor', 'hvac', 'medical', 'kitchen', 'process', 'other'];

    protected $fillable = [
        'organization_id',
        'name',
        'category',
        'load_type',
        'rated_power_w',
        'power_factor',
        'startup_factor',
        'daily_hours',
        'utilization_factor',
        'period',
        'priority',
        'notes',
        'is_active',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'rated_power_w' => 'float',
            'power_factor' => 'float',
            'startup_factor' => 'float',
            'daily_hours' => 'float',
            'utilization_factor' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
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

    /** Liste prête pour les sélecteurs (bilan énergétique, dimensionnement rapide). */
    public static function pickerList(?int $organizationId): array
    {
        return static::visibleToOrganization($organizationId)
            ->where('is_active', true)
            ->orderBy('category')
            ->orderBy('name')
            ->get(['id', 'name', 'category', 'load_type', 'rated_power_w', 'power_factor', 'startup_factor', 'daily_hours', 'utilization_factor', 'period', 'priority', 'notes'])
            ->toArray();
    }
}
