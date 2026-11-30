<?php

declare(strict_types=1);

namespace App\Domains\ElectricalDesign\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DiagramVersion extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'diagram_id',
        'version_number',
        'schema_version',
        'document_json',
        'netlist_json',
        'bom_extract_json',
        'svg_snapshot',
        'change_note',
        'created_by',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'version_number' => 'integer',
            'document_json' => 'array',
            'netlist_json' => 'array',
            'bom_extract_json' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function diagram(): BelongsTo
    {
        return $this->belongsTo(Diagram::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
