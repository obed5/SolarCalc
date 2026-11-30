<?php

declare(strict_types=1);

namespace App\Actions\Fortify;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules;

    /**
     * @param  array<string, string>  $input
     *
     * @throws ValidationException
     */
    public function create(array $input): User
    {
        Validator::make($input, [
            'organization_name' => ['required', 'string', 'max:255'],
            'name' => ['required', 'string', 'max:255'],
            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                Rule::unique(User::class),
            ],
            'password' => $this->passwordRules(),
        ])->validate();

        return DB::transaction(function () use ($input): User {
            $defaultNorm = NormProfile::where('is_system', true)->first();

            $organization = Organization::create([
                'name' => $input['organization_name'],
                'country_code' => 'CD',
                'default_currency' => 'USD',
                'default_norm_profile_id' => $defaultNorm?->id,
                'is_active' => true,
            ]);

            $user = User::create([
                'organization_id' => $organization->id,
                'name' => $input['name'],
                'email' => $input['email'],
                'job_title' => 'Administrateur',
                'is_active' => true,
                'password' => Hash::make($input['password']),
            ]);

            if (\Spatie\Permission\Models\Role::where('name', RolePermissions::ROLE_ADMIN)->exists()) {
                $user->assignRole(RolePermissions::ROLE_ADMIN);
            }

            return $user;
        });
    }
}
