<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Models;

use App\Domains\Administration\Models\Organization;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Quotation extends Model
{
    use SoftDeletes;

    public const STATUSES = ['draft', 'sent', 'approved', 'rejected', 'expired'];

    /** Moyens d'envoi au client ; « manual » = statut changé à la main. */
    public const SENT_VIA = ['whatsapp', 'email', 'other', 'manual'];

    protected $fillable = [
        'uuid',
        'organization_id',
        'project_id',
        'client_id',
        'reference',
        'version_number',
        'title',
        'status',
        'display_currency',
        'exchange_rate_usd_cdf',
        'exchange_rate_date',
        'labor_cost_usd',
        'transport_cost_usd',
        'margin_pct',
        'discount_pct',
        'tax_pct',
        'subtotal_equipment_usd',
        'total_ht_usd',
        'tax_amount_usd',
        'total_ttc_usd',
        'total_ttc_cdf',
        'valid_until',
        'sent_at',
        'sent_via',
        'notes',
        'terms_text',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'version_number' => 'integer',
            'exchange_rate_usd_cdf' => 'float',
            'exchange_rate_date' => 'date',
            'labor_cost_usd' => 'float',
            'transport_cost_usd' => 'float',
            'margin_pct' => 'float',
            'discount_pct' => 'float',
            'tax_pct' => 'float',
            'subtotal_equipment_usd' => 'float',
            'total_ht_usd' => 'float',
            'tax_amount_usd' => 'float',
            'total_ttc_usd' => 'float',
            'total_ttc_cdf' => 'float',
            'valid_until' => 'date',
            'sent_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $q): void {
            if (empty($q->uuid)) {
                $q->uuid = (string) Str::uuid();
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

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(QuotationItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeForOrganization(Builder $query, int $organizationId): Builder
    {
        return $query->where('organization_id', $organizationId);
    }
}
