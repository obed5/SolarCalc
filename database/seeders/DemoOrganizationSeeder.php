<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Administration\Models\ExchangeRate;
use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoOrganizationSeeder extends Seeder
{
    public function run(): void
    {
        $cdNorm = NormProfile::where('code', 'CD-IEC')->first();

        $org = Organization::updateOrCreate(
            ['slug' => 'solarcalc-demo-engineering'],
            [
                'name' => 'SolarCalc Demo Engineering (DÉMO)',
                'legal_name' => 'SolarCalc Demo Engineering SARL',
                'country_code' => 'CD',
                'default_currency' => 'USD',
                'default_norm_profile_id' => $cdNorm?->id,
                'address' => 'Kinshasa, RD Congo (Données de démonstration)',
                'email' => 'demo@solarcalc.local',
                'is_demo' => true,
                'is_active' => true,
            ]
        );

        $usersSpec = [
            ['email' => 'superadmin@solarcalc.local', 'name' => 'Super Admin Démo', 'job' => 'Super Administrateur', 'role' => RolePermissions::ROLE_SUPER_ADMIN],
            ['email' => 'admin@solarcalc.local', 'name' => 'Admin Bureau Démo', 'job' => 'Directeur Technique', 'role' => RolePermissions::ROLE_ADMIN],
            ['email' => 'ingenieur@solarcalc.local', 'name' => 'Ingénieur PV Démo', 'job' => 'Ingénieur Photovoltaïque & Électrique', 'role' => RolePermissions::ROLE_ENGINEER],
            ['email' => 'technicien@solarcalc.local', 'name' => 'Technicien Démo', 'job' => 'Technicien Électricien', 'role' => RolePermissions::ROLE_TECHNICIAN],
            ['email' => 'lecteur@solarcalc.local', 'name' => 'Lecteur Démo', 'job' => 'Auditeur / Lecteur', 'role' => RolePermissions::ROLE_VIEWER],
        ];

        $engineerUser = null;
        foreach ($usersSpec as $spec) {
            $user = User::updateOrCreate(
                ['email' => $spec['email']],
                [
                    'organization_id' => $org->id,
                    'name' => $spec['name'],
                    'job_title' => $spec['job'],
                    'is_active' => true,
                    'email_verified_at' => now(),
                    'password' => Hash::make('SolarCalc2026!'),
                ]
            );
            $user->syncRoles([$spec['role']]);
            if ($spec['role'] === RolePermissions::ROLE_ENGINEER) {
                $engineerUser = $user;
            }
        }

        ExchangeRate::updateOrCreate(
            [
                'organization_id' => $org->id,
                'base_currency' => 'USD',
                'quote_currency' => 'CDF',
                'effective_date' => now()->toDateString(),
            ],
            [
                'rate' => 2850.0000,
                'source_note' => 'Taux indicatif de démonstration — à mettre à jour selon BCC / taux commercial',
                'created_by' => $engineerUser?->id,
            ]
        );

        $client = Client::updateOrCreate(
            ['organization_id' => $org->id, 'name' => 'Clinique Horizon Santé (DÉMO)'],
            [
                'type' => 'institution',
                'contact_name' => 'Dr. M. Kabongo',
                'email' => 'contact@clinique-horizon.demo',
                'phone' => '+243 81 000 0000',
                'city' => 'Kinshasa',
                'country' => 'RD Congo',
                'notes' => 'Client de démonstration pour illustrer un projet multi-bâtiments.',
                'is_demo' => true,
                'created_by' => $engineerUser?->id,
            ]
        );

        $project = Project::updateOrCreate(
            ['organization_id' => $org->id, 'reference' => 'SC-DEMO-0001'],
            [
                'client_id' => $client->id,
                'norm_profile_id' => $cdNorm?->id,
                'name' => 'Electrification Solaire Hybride — Site Médical (DÉMO)',
                'description' => 'Jeu de démonstration multi-bâtiments : bâtiment principal triphasé et annexe laboratoire monophasée.',
                'status' => 'in_study',
                'country' => 'RD Congo',
                'city' => 'Kinshasa',
                'latitude' => -4.3276,
                'longitude' => 15.3136,
                'altitude_m' => 310,
                'site_hsp_annual' => 4.80,
                'site_temp_min_c' => 15.00,
                'site_temp_max_c' => 38.00,
                'solar_data_source' => 'DÉMO — Estimation indicative Kinshasa (remplacer par export PVGIS / NASA POWER pour étude réelle)',
                'is_demo' => true,
                'assigned_engineer_id' => $engineerUser?->id,
                'created_by' => $engineerUser?->id,
            ]
        );

        $project->buildings()->updateOrCreate(
            ['code' => 'BAT-01'],
            [
                'name' => 'Bâtiment Principal Soins & Bloc',
                'usage_type' => 'healthcare',
                'system_type' => 'hybrid',
                'phase_type' => 'three_phase',
                'nominal_voltage_v' => 400.00,
                'frequency_hz' => 50,
                'earthing_system' => 'TT',
                'roof_area_m2' => 180.00,
                'roof_azimuth_deg' => 0.00,
                'roof_tilt_deg' => 12.00,
                'shading_loss_pct' => 3.00,
                'notes' => 'Bâtiment critique nécessitant continuité de service hybride + batteries.',
            ]
        );

        $project->buildings()->updateOrCreate(
            ['code' => 'BAT-02'],
            [
                'name' => 'Annexe Laboratoire & Chaîne du Froid',
                'usage_type' => 'healthcare',
                'system_type' => 'off_grid',
                'phase_type' => 'single_phase',
                'nominal_voltage_v' => 230.00,
                'frequency_hz' => 50,
                'earthing_system' => 'TT',
                'roof_area_m2' => 65.00,
                'roof_azimuth_deg' => 0.00,
                'roof_tilt_deg' => 10.00,
                'shading_loss_pct' => 2.00,
                'notes' => 'Système autonome dédié aux réfrigérateurs vaccins et paillasses.',
            ]
        );
    }
}
