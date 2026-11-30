<?php

declare(strict_types=1);

namespace App\Domains\Administration\Models;

use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Organization extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'name',
        'slug',
        'legal_name',
        'tax_id',
        'country_code',
        'default_currency',
        'default_norm_profile_id',
        'address',
        'phone',
        'email',
        'logo_path',
        'settings_json',
        'is_demo',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'settings_json' => 'array',
            'is_demo' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $org): void {
            if (empty($org->uuid)) {
                $org->uuid = (string) Str::uuid();
            }
            if (empty($org->slug)) {
                $org->slug = Str::slug($org->name).'-'.Str::lower(Str::random(5));
            }
        });
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function clients(): HasMany
    {
        return $this->hasMany(Client::class);
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    public function defaultNormProfile(): BelongsTo
    {
        return $this->belongsTo(NormProfile::class, 'default_norm_profile_id');
    }

    public function exchangeRates(): HasMany
    {
        return $this->hasMany(ExchangeRate::class);
    }
}
