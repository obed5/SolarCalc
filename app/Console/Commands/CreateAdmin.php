<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Spatie\Permission\Models\Role;

/**
 * L'inscription publique étant fermée, cette commande crée le premier administrateur
 * (et l'entreprise si elle n'existe pas). Le mot de passe est demandé sans être affiché.
 */
class CreateAdmin extends Command
{
    protected $signature = 'app:create-admin';

    protected $description = 'Crée un administrateur, et l’entreprise si aucune n’existe';

    public function handle(): int
    {
        if (! Role::where('name', RolePermissions::ROLE_ADMIN)->exists()) {
            $this->error('Rôles absents : lancez d’abord « php artisan db:seed --class=RolePermissionSeeder --force ».');

            return self::FAILURE;
        }

        $ownerId = config('solarcalc.owner_organization_id');
        $organization = $ownerId ? Organization::find((int) $ownerId) : Organization::orderBy('id')->first();

        $data = [
            'organization_name' => $organization?->name ?? $this->ask('Nom de l’entreprise', (string) config('app.name')),
            'name' => $this->ask('Nom de l’administrateur'),
            'email' => $this->ask('Adresse e-mail'),
            'password' => $this->secret('Mot de passe'),
            'password_confirmation' => $this->secret('Confirmez le mot de passe'),
        ];

        $validator = Validator::make($data, [
            'organization_name' => ['required', 'string', 'max:255'],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(User::class)],
            'password' => ['required', 'string', Password::default(), 'confirmed'],
        ]);
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        DB::transaction(function () use ($data, $organization): void {
            $organization ??= Organization::create([
                'name' => $data['organization_name'],
                'country_code' => 'CD',
                'default_currency' => 'USD',
                'default_norm_profile_id' => NormProfile::where('is_system', true)->value('id'),
                'is_active' => true,
            ]);
            User::create([
                'organization_id' => $organization->id,
                'name' => $data['name'],
                'email' => $data['email'],
                'job_title' => 'Administrateur',
                'is_active' => true,
                'password' => Hash::make($data['password']),
            ])->assignRole(RolePermissions::ROLE_ADMIN);
        });

        $this->info("Administrateur créé pour « {$data['organization_name']} ».");

        return self::SUCCESS;
    }
}
