<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RolePermissionSeeder::class,
            NormProfileSeeder::class,
            ApplianceLibrarySeeder::class,
        ]);

        if (! app()->isProduction() && config('solarcalc.demo_mode')) {
            $this->call([
                DemoOrganizationSeeder::class,
                DemoCatalogSeeder::class,
                DemoStudiesSeeder::class,
            ]);
        }
    }
}
