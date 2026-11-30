<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\BackupRecord;
use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Reports\Models\Report;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\NormProfileSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Phase6ModulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(NormProfileSeeder::class);
        $this->seed(DemoCatalogSeeder::class);
    }

    private function createOrgWithUser(string $role): array
    {
        $org = Organization::create([
            'name' => 'Bureau E2E '.uniqid(),
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return [$org, $user];
    }

    public function test_complete_end_to_end_pipeline_from_project_to_simulation_quotation_and_pdf_report(): void
    {
        Storage::fake('local');

        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [, $otherOrgEngineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);

        $client = Client::create([
            'organization_id' => $org->id,
            'type' => 'company',
            'name' => 'Clinique Kolwezi E2E',
            'country' => 'RD Congo',
            'city' => 'Kolwezi',
        ]);
        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'reference' => 'SC-E2E-001',
            'name' => 'Centrale Hybride E2E',
            'status' => 'in_study',
            'country' => 'RD Congo',
            'city' => 'Kolwezi',
            'site_hsp_annual' => 5.2,
            'site_temp_min_c' => 10.0,
            'site_temp_max_c' => 36.0,
            'solar_data_source' => 'PVGIS 5.2 SARAH2',
        ]);
        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'BAT-01',
            'name' => 'Bâtiment Principal',
            'usage_type' => 'healthcare',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
            'roof_area_m2' => 160,
        ]);

        // 1. Appliances + Energy balance
        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/energy/appliances", [
            'name' => 'Équipements médicaux',
            'category' => 'medical',
            'load_type' => 'AC',
            'rated_power_w' => 1000,
            'power_factor' => 0.9,
            'startup_factor' => 1.5,
            'quantity' => 2,
            'daily_hours' => 10,
            'utilization_factor' => 0.8,
            'simultaneity_factor' => 0.9,
            'priority' => 'critical',
        ])->assertRedirect();
        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/energy/run")->assertRedirect();

        // 2. PV, Battery, Compatibility
        $panel = EquipmentItem::where('category', 'pv_panel')->firstOrFail();
        $battery = EquipmentItem::where('category', 'battery')->firstOrFail();
        $inverter = EquipmentItem::where('category', 'inverter')->where('specs_json->phase_type', 'three_phase')->firstOrFail();

        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/solar/pv", [
            'panel_id' => $panel->id,
        ])->assertRedirect();

        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/solar/battery", [
            'battery_id' => $battery->id,
            'autonomy_days' => 1.0,
            'bus_voltage_v' => 48,
            'dod_pct' => 85,
            'round_trip_efficiency_pct' => 95,
        ])->assertRedirect();

        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/solar/compatibility", [
            'panel_id' => $panel->id,
            'inverter_id' => $inverter->id,
            'panels_per_string' => 10,
            'strings_per_mppt' => 1,
            'used_mppt_count' => 2,
        ])->assertRedirect();

        // 3. Hourly Simulation (8760h)
        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/simulation/run", [
            'horizon' => '8760h',
            'initial_soc_pct' => 70,
            'has_grid_or_gen_backup' => true,
        ])->assertRedirect();

        $simRun = CalculationRun::where('building_id', $building->id)
            ->where('module_type', 'hourly_simulation')
            ->firstOrFail();
        $this->assertSame(8760, $simRun->outputs_json['steps_simulated']);

        // 4. Quotation auto-populated from BOM + Dual Currency USD/CDF verification
        $this->actingAs($engineer)->post('/quotations', [
            'project_id' => $project->id,
            'title' => 'Devis Hybride Kolwezi',
            'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2850,
            'labor_cost_usd' => 1000,
            'transport_cost_usd' => 250,
            'margin_pct' => 10,
            'discount_pct' => 0,
            'tax_pct' => 16,
            'auto_populate_bom' => true,
        ])->assertRedirect();

        $quotation = Quotation::where('project_id', $project->id)->firstOrFail();
        $this->assertGreaterThanOrEqual(3, $quotation->items()->count());
        $this->assertGreaterThan(0, $quotation->total_ttc_usd);
        $this->assertEqualsWithDelta($quotation->total_ttc_usd * 2850, $quotation->total_ttc_cdf, 1.0);

        // 5. Consolidated PDF Report generation & isolation check
        $this->actingAs($engineer)->post('/reports/generate', [
            'project_id' => $project->id,
            'quotation_id' => $quotation->id,
            'report_type' => 'full_study',
            'sections' => ['energy', 'solar', 'compatibility', 'simulation', 'quotation', 'warnings'],
        ])->assertRedirect('/reports');

        $report = Report::where('project_id', $project->id)->firstOrFail();
        $this->assertGreaterThan(1000, $report->file_size_bytes);

        $pdfDownload = $this->actingAs($engineer)->get("/reports/{$report->id}/download");
        $pdfDownload->assertOk();
        $this->assertStringStartsWith('%PDF-', Storage::disk('local')->get($report->file_path));

        // Cross-org isolation on report download & quotation
        $this->actingAs($otherOrgEngineer)->get("/reports/{$report->id}/download")->assertForbidden();
        $this->actingAs($otherOrgEngineer)->get("/quotations/{$quotation->id}")->assertForbidden();
    }

    public function test_administration_rbac_exchange_rates_norms_and_superadmin_mysql_backup(): void
    {
        [$org, $admin] = $this->createOrgWithUser(RolePermissions::ROLE_ADMIN);
        [, $superAdmin] = $this->createOrgWithUser(RolePermissions::ROLE_SUPER_ADMIN);
        $viewer = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $viewer->assignRole(RolePermissions::ROLE_VIEWER);

        // Viewer blocked from admin panel
        $this->actingAs($viewer)->get('/admin')->assertForbidden();

        // Admin can access admin, update org, add rate & custom norm, but CANNOT run system backup
        $this->actingAs($admin)->get('/admin')->assertOk();
        $this->actingAs($admin)->post('/admin/exchange-rates', [
            'rate' => 2910.50,
            'effective_date' => now()->toDateString(),
            'source_note' => 'BCC',
        ])->assertRedirect('/admin');

        $this->actingAs($admin)->post('/admin/norm-profiles', [
            'code' => 'CD-KATANGA',
            'name' => 'Profil Katanga Industriel',
            'country_code' => 'CD',
            'standard_reference' => 'IEC 60364 / IEC 62548',
            'nominal_voltage_mono_v' => 220,
            'nominal_voltage_tri_v' => 380,
            'frequency_hz' => 50,
            'max_vdrop_dc_pct' => 1.5,
            'max_vdrop_ac_lighting_pct' => 3.0,
            'max_vdrop_ac_other_pct' => 5.0,
            'earth_touch_voltage_limit_v' => 50,
        ])->assertRedirect('/admin');

        $this->actingAs($admin)->post('/admin/backups')->assertForbidden();

        // SuperAdmin can execute real MySQL backup with SHA-256 verification
        $this->actingAs($superAdmin)->post('/admin/backups', [
            'notes' => 'Test backup automatisé',
        ])->assertRedirect('/admin');

        $backup = BackupRecord::latest('id')->firstOrFail();
        $this->assertSame('completed', $backup->status);
        $this->assertNotNull($backup->sha256_checksum);
        $this->assertGreaterThan(100, $backup->file_size_bytes);

        // Cleanup test backup file
        if (Storage::disk('local')->exists($backup->file_path)) {
            Storage::disk('local')->delete($backup->file_path);
        }
    }
}
