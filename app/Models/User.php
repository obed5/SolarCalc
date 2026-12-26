<?php

declare(strict_types=1);

namespace App\Models;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasRoles, Notifiable, SoftDeletes;

    protected $fillable = [
        'organization_id',
        'name',
        'email',
        'job_title',
        'phone',
        'locale',
        'is_active',
        'last_login_at',
        'password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'is_active' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function isSuperAdmin(): bool
    {
        return $this->hasRole(RolePermissions::ROLE_SUPER_ADMIN);
    }

    /**
     * Peut modifier le catalogue et la bibliothèque communs à toutes les organisations :
     * super administrateur, ou administrateur de l'entreprise propriétaire de l'installation.
     */
    public function managesSharedCatalog(): bool
    {
        return once(function (): bool {
            if ($this->isSuperAdmin()) {
                return true;
            }
            $ownerId = (int) (config('solarcalc.owner_organization_id') ?: Organization::withTrashed()->min('id'));

            return $ownerId > 0
                && (int) $this->organization_id === $ownerId
                && $this->hasRole(RolePermissions::ROLE_ADMIN);
        });
    }

    public function belongsToOrganization(?int $organizationId): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        return $organizationId !== null && $this->organization_id === $organizationId;
    }
}
