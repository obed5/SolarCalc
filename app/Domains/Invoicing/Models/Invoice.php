<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Models;

use App\Domains\Administration\Models\Organization;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Invoice extends Model
{
    public const STATUSES = ['issued', 'partially_paid', 'paid', 'cancelled'];

    protected $fillable = [
        'uuid',
        'organization_id',
        'quotation_id',
        'project_id',
        'client_id',
        'reference',
        'status',
        'issue_date',
        'due_date',
        'display_currency',
        'exchange_rate_usd_cdf',
        'deposit_requested_pct',
        'total_ht_usd',
        'tax_pct',
        'tax_amount_usd',
        'total_ttc_usd',
        'total_ttc_cdf',
        'amount_paid_usd',
        'balance_usd',
        'notes',
        'payment_terms',
        'cancelled_at',
        'cancellation_reason',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date',
            'due_date' => 'date',
            'exchange_rate_usd_cdf' => 'float',
            'deposit_requested_pct' => 'float',
            'total_ht_usd' => 'float',
            'tax_pct' => 'float',
            'tax_amount_usd' => 'float',
            'total_ttc_usd' => 'float',
            'total_ttc_cdf' => 'float',
            'amount_paid_usd' => 'float',
            'balance_usd' => 'float',
            'cancelled_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $invoice): void {
            if (empty($invoice->uuid)) {
                $invoice->uuid = (string) Str::uuid();
            }
        });
    }

    public function depositRequestedUsd(): float
    {
        return round($this->total_ttc_usd * $this->deposit_requested_pct / 100.0, 2);
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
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
        return $this->hasMany(InvoiceItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(InvoicePayment::class)->orderBy('paid_at')->orderBy('id');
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
