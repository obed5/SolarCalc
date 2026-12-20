<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InvoiceItem extends Model
{
    protected $fillable = [
        'invoice_id',
        'equipment_item_id',
        'category',
        'description',
        'unit',
        'quantity',
        'unit_price_usd',
        'line_total_usd',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'float',
            'unit_price_usd' => 'float',
            'line_total_usd' => 'float',
            'sort_order' => 'integer',
        ];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}
