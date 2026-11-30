<?php

declare(strict_types=1);

namespace App\Domains\Administration\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BackupRecord extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'organization_id',
        'initiated_by',
        'disk',
        'file_path',
        'file_size_bytes',
        'sha256_checksum',
        'status',
        'notes',
        'created_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'file_size_bytes' => 'integer',
            'created_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function initiator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'initiated_by');
    }
}
