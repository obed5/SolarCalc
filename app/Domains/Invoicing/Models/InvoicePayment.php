<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class InvoicePayment extends Model
{
    public const METHODS = ['cash', 'mobile_money', 'bank_transfer', 'cheque', 'card', 'other'];

    protected $fillable = [
        'uuid',
        'organization_id',
        'invoice_id',
        'paid_at',
        'currency',
        'amount',
        'amount_usd',
        'method',
        'provider',
        'transaction_reference',
        'is_deposit',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'paid_at' => 'date',
            'amount' => 'float',
            'amount_usd' => 'float',
            'is_deposit' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $payment): void {
            if (empty($payment->uuid)) {
                $payment->uuid = (string) Str::uuid();
            }
        });
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
