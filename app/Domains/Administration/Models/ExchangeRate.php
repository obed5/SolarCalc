<?php

declare(strict_types=1);

namespace App\Domains\Administration\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExchangeRate extends Model
{
    protected $fillable = [
        'organization_id',
        'base_currency',
        'quote_currency',
        'rate',
        'effective_date',
        'source_note',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'rate' => 'float',
            'effective_date' => 'date',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
