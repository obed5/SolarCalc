<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalCalculations\Models\ElectricalCircuit;
use App\Domains\EnergyConsumption\Models\Appliance;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Pack1PolishTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    private function createOrgUser(string $role, ?Organization $org = null): User
    {
        $organization = $org ?? Organization::create([
            'name' => 'Org Pack1 '.uniqid(),
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);

        $user = User::factory()->create([
            'organization_id' => $organization->id,
            'is_active' => true,
        ]);
        $user->assignRole($role);

        return $user;
    }

    public function test_appliance_update_with_24h_schedule_and_circuit_update(): void
    {
        $engineer = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);
        $client = Client::create([
            'organization_id' => $engineer->organization_id,
            'type' => 'company',
            'name' => 'Client Pack1',
            'country' => 'RD Congo',
        ]);
        $project = Project::create([
            'organization_id' => $engineer->organization_id,
            'client_id' => $client->id,
            'reference' => 'SC-PK1-001',
            'name' => 'Projet Pack1',
            'status' => 'in_study',
            'country' => 'RD Congo',
        ]);
        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'BAT-01',
            'name' => 'Bloc 1',
            'usage_type' => 'commercial',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
        ]);

        $appliance = Appliance::create([
            'building_id' => $building->id,
            'name' => 'Éclairage Extérieur',
            'category' => 'lighting',
            'load_type' => 'AC',
            'rated_power_w' => 100,
            'power_factor' => 0.95,
            'startup_factor' => 1.0,
            'quantity' => 5,
            'daily_hours' => 6,
            'utilization_factor' => 1.0,
            'simultaneity_factor' => 1.0,
            'priority' => 'normal',
        ]);

        // Update with pure night 24h profile (18h..23h = 6 hours)
        $nightProfile = array_fill(0, 24, 0);
        for ($h = 18; $h < 24; $h++) {
            $nightProfile[$h] = 1;
        }

        $this->actingAs($engineer)
            ->put("/projects/{$project->id}/buildings/{$building->id}/energy/appliances/{$appliance->id}", [
                'name' => 'Éclairage Nuit Sécurité',
                'category' => 'lighting',
                'load_type' => 'AC',
                'rated_power_w' => 100,
                'power_factor' => 0.95,
                'startup_factor' => 1.0,
                'quantity' => 5,
                'daily_hours' => 6,
                'utilization_factor' => 1.0,
                'simultaneity_factor' => 1.0,
                'priority' => 'critical',
                'hourly_profile_json' => $nightProfile,
            ])
            ->assertRedirect();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/energy/run")
            ->assertRedirect();

        $run = CalculationRun::where('building_id', $building->id)->where('module_type', 'energy_balance')->firstOrFail();
        $this->assertEqualsWithDelta(100.0, $run->outputs_json['night_share_pct'], 0.1);

        // Circuit update check
        $circuit = ElectricalCircuit::create([
            'building_id' => $building->id,
            'code' => 'C-01',
            'name' => 'Prises',
            'circuit_type' => 'socket',
            'phase_assignment' => 'L1',
            'voltage_v' => 230,
            'power_w' => 2000,
            'power_factor' => 0.9,
            'length_m' => 20,
            'conductor_material' => 'Cu',
            'insulation_type' => 'XLPE',
            'installation_method' => 'C',
            'ambient_temp_c' => 30,
            'grouping_circuits_count' => 1,
        ]);

        $this->actingAs($engineer)
            ->put("/projects/{$project->id}/buildings/{$building->id}/electrical/circuits/{$circuit->id}", [
                'code' => 'C-01',
                'name' => 'Prises Informatique',
                'circuit_type' => 'socket',
                'phase_assignment' => 'L2',
                'voltage_v' => 230,
                'power_w' => 2800,
                'power_factor' => 0.92,
                'length_m' => 30,
                'conductor_material' => 'Cu',
                'insulation_type' => 'XLPE',
                'installation_method' => 'C',
                'ambient_temp_c' => 35,
                'grouping_circuits_count' => 2,
            ])
            ->assertRedirect();

        $circuit->refresh();
        $this->assertSame('L2', $circuit->phase_assignment);
        $this->assertEqualsWithDelta(2800.0, $circuit->power_w, 0.01);
    }

    public function test_catalog_pdf_datasheet_upload_and_multi_tenant_download_protection(): void
    {
        Storage::fake('local');

        $engineerA = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);
        $engineerB = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);

        $fakePdf = UploadedFile::fake()->create('jinko_550w.pdf', 120, 'application/pdf');

        $this->actingAs($engineerA)->post('/catalog', [
            'category' => 'pv_panel',
            'manufacturer' => 'JinkoSolar',
            'model' => 'Tiger Neo 550W',
            'datasheet_reference' => 'JKM550N-72HL4',
            'source_name' => 'Fiche fabricant officielle',
            'unit_label' => 'panneau',
            'datasheet_file' => $fakePdf,
            'specs_json' => ['power_wp' => 550, 'voc_v' => 49.6, 'vmpp_v' => 41.8, 'isc_a' => 14.0, 'impp_a' => 13.16],
        ])->assertRedirect('/catalog');

        $item = EquipmentItem::where('datasheet_reference', 'JKM550N-72HL4')->firstOrFail();
        $this->assertNotNull($item->datasheet_file_path);

        // Same org can view datasheet PDF
        $this->actingAs($engineerA)->get("/catalog/{$item->id}/datasheet")->assertOk();

        // Cross-org engineer is denied
        $this->actingAs($engineerB)->get("/catalog/{$item->id}/datasheet")->assertForbidden();
    }

    public function test_admin_can_update_user_role_and_status_but_cannot_escalate_to_super_admin(): void
    {
        $org = Organization::create([
            'name' => 'Org Admin RBAC',
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $admin = $this->createOrgUser(RolePermissions::ROLE_ADMIN, $org);
        $tech = $this->createOrgUser(RolePermissions::ROLE_TECHNICIAN, $org);

        // Promote technician to engineer & deactivate
        $this->actingAs($admin)->patch("/admin/users/{$tech->id}", [
            'role' => RolePermissions::ROLE_ENGINEER,
            'is_active' => false,
        ])->assertRedirect('/admin');

        $tech->refresh();
        $this->assertTrue($tech->hasRole(RolePermissions::ROLE_ENGINEER));
        $this->assertFalse($tech->is_active);

        // Admin cannot escalate anyone to super_admin
        $this->actingAs($admin)->patch("/admin/users/{$tech->id}", [
            'role' => RolePermissions::ROLE_SUPER_ADMIN,
        ])->assertSessionHasErrors('role');
    }
}
