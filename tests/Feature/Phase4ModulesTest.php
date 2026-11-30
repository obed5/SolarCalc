<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\NormProfileSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Phase4ModulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(NormProfileSeeder::class);
        $this->seed(DemoCatalogSeeder::class);
    }

    private function createBuildingContext(string $role = RolePermissions::ROLE_ENGINEER): array
    {
        $org = Organization::create([
            'name' => 'Bureau Test Ph4',
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        $client = Client::create([
            'organization_id' => $org->id,
            'type' => 'company',
            'name' => 'Client Ph4',
            'country' => 'RD Congo',
        ]);
        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'reference' => 'SC-PH4-001',
            'name' => 'Projet Ingénierie Ph4',
            'status' => 'in_study',
            'country' => 'RD Congo',
            'site_hsp_annual' => 4.9,
            'site_temp_min_c' => 12.0,
            'site_temp_max_c' => 38.0,
            'solar_data_source' => 'PVGIS 5.2 SARAH2',
        ]);
        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'BAT-01',
            'name' => 'Bâtiment Principal',
            'usage_type' => 'commercial',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
            'roof_area_m2' => 150,
        ]);

        return [$user, $project, $building];
    }

    public function test_catalog_enforces_datasheet_and_source_traceability(): void
    {
        [$engineer] = $this->createBuildingContext();

        $this->actingAs($engineer)
            ->post('/catalog', [
                'category' => 'pv_panel',
                'manufacturer' => 'Longi',
                'model' => 'Hi-MO 6 580W',
                'datasheet_reference' => '',
                'source_name' => '',
                'unit_label' => 'panneau',
                'specs_json' => ['power_wp' => 580, 'voc_v' => 51, 'vmpp_v' => 43, 'isc_a' => 14.2, 'impp_a' => 13.5],
            ])
            ->assertSessionHasErrors(['datasheet_reference', 'source_name']);

        $this->actingAs($engineer)
            ->post('/catalog', [
                'category' => 'pv_panel',
                'manufacturer' => 'Longi',
                'model' => 'Hi-MO 6 580W',
                'datasheet_reference' => 'LR5-72HTH-580M-V1',
                'source_name' => 'Fiche constructeur officielle LONGi',
                'unit_price_usd' => 165,
                'unit_label' => 'panneau',
                'specs_json' => ['power_wp' => 580, 'voc_v' => 51, 'vmpp_v' => 43, 'isc_a' => 14.2, 'impp_a' => 13.5],
            ])
            ->assertRedirect('/catalog');

        $this->assertDatabaseHas('equipment_items', [
            'manufacturer' => 'Longi',
            'datasheet_reference' => 'LR5-72HTH-580M-V1',
            'is_demo' => false,
        ]);
    }

    public function test_full_versioned_study_pipeline_persists_energy_pv_battery_compatibility_and_electrical(): void
    {
        [$engineer, $project, $building] = $this->createBuildingContext();

        $panel = EquipmentItem::where('category', 'pv_panel')->firstOrFail();
        $battery = EquipmentItem::where('category', 'battery')->firstOrFail();
        $inverter = EquipmentItem::where('category', 'inverter')->where('specs_json->phase_type', 'three_phase')->firstOrFail();

        // 1. Add appliance & run energy balance twice to verify immutable versioning (v1 -> v2)
        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/energy/appliances", [
                'name' => 'Climatiseurs Bureau',
                'category' => 'hvac',
                'load_type' => 'AC',
                'rated_power_w' => 1500,
                'power_factor' => 0.90,
                'startup_factor' => 1.5,
                'quantity' => 2,
                'daily_hours' => 8,
                'utilization_factor' => 0.8,
                'simultaneity_factor' => 0.9,
                'priority' => 'normal',
            ])
            ->assertRedirect();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/energy/run")
            ->assertRedirect();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/energy/run")
            ->assertRedirect();

        $this->assertSame(2, CalculationRun::where('building_id', $building->id)->where('module_type', 'energy_balance')->count());
        $this->assertSame(1, CalculationRun::where('building_id', $building->id)->where('module_type', 'energy_balance')->where('is_current', true)->count());

        // 2. Run PV Sizing
        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/solar/pv", [
                'panel_id' => $panel->id,
            ])
            ->assertRedirect();

        // 3. Run Battery Sizing
        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/solar/battery", [
                'battery_id' => $battery->id,
                'autonomy_days' => 1.0,
                'bus_voltage_v' => 48,
                'dod_pct' => 85,
                'round_trip_efficiency_pct' => 95,
            ])
            ->assertRedirect();

        // 4. Run Compatibility
        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/solar/compatibility", [
                'panel_id' => $panel->id,
                'inverter_id' => $inverter->id,
                'panels_per_string' => 10,
                'strings_per_mppt' => 1,
                'used_mppt_count' => 2,
            ])
            ->assertRedirect();

        $compRun = CalculationRun::where('building_id', $building->id)
            ->where('module_type', 'compatibility')
            ->where('is_current', true)
            ->firstOrFail();
        $this->assertTrue($compRun->outputs_json['is_compatible']);

        // 5. Add Electrical Circuit & Run IEC Calc
        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/electrical/circuits", [
                'code' => 'C-CLIM-01',
                'name' => 'Climatisation',
                'circuit_type' => 'hvac',
                'phase_assignment' => 'L1',
                'voltage_v' => 230,
                'power_w' => 3000,
                'power_factor' => 0.90,
                'length_m' => 25,
                'conductor_material' => 'Cu',
                'insulation_type' => 'XLPE',
                'installation_method' => 'C',
                'ambient_temp_c' => 35,
                'grouping_circuits_count' => 2,
            ])
            ->assertRedirect();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/electrical/run", [
                'upstream_icc_ka' => 6,
                'soil_resistivity_ohm_m' => 120,
                'rod_length_m' => 2,
                'rod_count' => 2,
                'rcd_sensitivity_ma' => 30,
            ])
            ->assertRedirect();

        $circuit = $building->electricalCircuits()->where('code', 'C-CLIM-01')->firstOrFail();
        $this->assertNotNull($circuit->calculated_section_mm2);
        $this->assertNotNull($circuit->calculated_vdrop_pct);
    }

    public function test_viewer_cannot_execute_calculations(): void
    {
        [$viewer, $project, $building] = $this->createBuildingContext(RolePermissions::ROLE_VIEWER);

        $this->actingAs($viewer)
            ->get("/projects/{$project->id}/buildings/{$building->id}/energy")
            ->assertOk();

        $this->actingAs($viewer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/energy/run")
            ->assertForbidden();
    }
}
