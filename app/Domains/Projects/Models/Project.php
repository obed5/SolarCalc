<?php

declare(strict_types=1);

namespace App\Domains\Projects\Models;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Models\Organization;
use App\Domains\Buildings\Models\Building;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Project extends Model
{
    use SoftDeletes;

    /** Énergie (solaire, électricité), courants faibles (caméras, téléphonie, accès…) ou les deux. */
    public const ACTIVITIES = ['energy', 'low_voltage', 'mixed'];

    protected $fillable = [
        'uuid',
        'organization_id',
        'client_id',
        'norm_profile_id',
        'reference',
        'name',
        'description',
        'status',
        'activity',
        'visibility',
        'country',
        'city',
        'address',
        'latitude',
        'longitude',
        'altitude_m',
        'site_hsp_annual',
        'site_hsp_monthly_json',
        'site_temp_min_c',
        'site_temp_max_c',
        'solar_data_source',
        'is_demo',
        'archived_at',
        'archived_by',
        'duplicated_from_project_id',
        'assigned_engineer_id',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'altitude_m' => 'float',
            'site_hsp_annual' => 'float',
            'site_hsp_monthly_json' => 'array',
            'site_temp_min_c' => 'float',
            'site_temp_max_c' => 'float',
            'is_demo' => 'boolean',
            'archived_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $project): void {
            if (empty($project->uuid)) {
                $project->uuid = (string) Str::uuid();
            }
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function normProfile(): BelongsTo
    {
        return $this->belongsTo(NormProfile::class);
    }

    public function buildings(): HasMany
    {
        return $this->hasMany(Building::class);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProjectVariant::class);
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'project_members')
            ->withPivot('role')
            ->withTimestamps();
    }

    public function scopeVisibleToUser(Builder $query, User $user): Builder
    {
        if ($user->isSuperAdmin() || $user->hasRole('admin')) {
            return $user->isSuperAdmin()
                ? $query
                : $query->where('organization_id', (int) $user->organization_id);
        }

        return $query
            ->where('organization_id', (int) $user->organization_id)
            ->where(function (Builder $q) use ($user): void {
                $q->where('visibility', 'organization')
                    ->orWhere('created_by', $user->id)
                    ->orWhere('assigned_engineer_id', $user->id)
                    ->orWhereHas('members', fn (Builder $m) => $m->where('users.id', $user->id));
            });
    }

    public function assignedEngineer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_engineer_id');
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
