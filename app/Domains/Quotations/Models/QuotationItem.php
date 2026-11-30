<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Models;

use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuotationItem extends Model
{
    protected $fillable = [
        'quotation_id',
        'building_id',
        'equipment_item_id',
        'category',
        'description',
        'unit',
        'quantity',
        'unit_price_usd',
        'margin_pct',
        'line_total_usd',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'float',
            'unit_price_usd' => 'float',
            'margin_pct' => 'float',
            'line_total_usd' => 'float',
            'sort_order' => 'integer',
        ];
    }

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }

    public function equipmentItem(): BelongsTo
    {
        return $this->belongsTo(EquipmentItem::class);
    }
}
