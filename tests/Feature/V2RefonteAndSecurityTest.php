<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Models\ProjectVariant;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Models\QuotationItem;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\NormProfileSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class V2RefonteAndSecurityTest extends TestCase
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
            'name' => 'Bureau V2 '.uniqid(),
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return [$org, $user];
    }

    private function createProjectFixture(Organization $org, User $owner, string $visibility = 'organization'): array
    {
        $client = Client::create([
            'organization_id' => $org->id,
            'type' => 'company',
            'name' => 'Client Test '.uniqid(),
            'country' => 'RD Congo',
            'city' => 'Lubumbashi',
        ]);

        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'created_by' => $owner->id,
            'visibility' => $visibility,
            'reference' => 'SC-V2-'.random_int(100, 999),
            'name' => 'Centrale Solaire V2',
            'status' => 'in_study',
            'country' => 'RD Congo',
            'city' => 'Lubumbashi',
            'site_hsp_annual' => 5.3,
            'site_temp_min_c' => 10.0,
            'site_temp_max_c' => 36.0,
            'solar_data_source' => 'PVGIS 5.2 SARAH2',
        ]);

        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'BAT-A',
            'name' => 'Bâtiment Principal',
            'usage_type' => 'commercial',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
        ]);

        return [$client, $project, $building];
    }

    public function test_p0_svg_underlay_upload_is_rejected_to_prevent_stored_xss(): void
    {
        Storage::fake('local');
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [, $project, $building] = $this->createProjectFixture($org, $engineer);

        $diagram = Diagram::create([
            'organization_id' => $org->id,
            'project_id' => $project->id,
            'building_id' => $building->id,
            'title' => 'Schéma Test Sécurité',
            'diagram_type' => 'pv_schematic',
            'standard_code' => 'IEC',
            'created_by' => $engineer->id,
        ]);

        $maliciousSvg = UploadedFile::fake()->createWithContent(
            'exploit.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        );

        $this->actingAs($engineer)
            ->postJson(route('projects.buildings.diagrams.underlay.store', [$project, $building, $diagram]), [
                'file' => $maliciousSvg,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['file']);
    }

    public function test_p0_cross_tenant_idor_blocked_on_default_norm_profile_and_quotation_equipment(): void
    {
        [$orgA, $adminA] = $this->createOrgWithUser(RolePermissions::ROLE_ADMIN);
        [$orgB] = $this->createOrgWithUser(RolePermissions::ROLE_ADMIN);

        // Private norm profile belonging exclusively to Org B
        $orgBNorm = NormProfile::create([
            'organization_id' => $orgB->id,
            'code' => 'PRIV-B-'.uniqid(),
            'name' => 'Norme Privée B',
            'country_code' => 'CD',
            'standard_reference' => 'IEC 60364',
            'nominal_voltage_mono_v' => 230,
            'nominal_voltage_tri_v' => 400,
            'frequency_hz' => 50,
            'max_vdrop_dc_pct' => 2,
            'max_vdrop_ac_lighting_pct' => 3,
            'max_vdrop_ac_other_pct' => 5,
            'earth_touch_voltage_limit_v' => 50,
            'is_active' => true,
        ]);

        // Admin A attempts to bind Org B's private norm profile
        $this->actingAs($adminA)
            ->put(route('admin.organization.update'), [
                'name' => $orgA->name,
                'country_code' => 'CD',
                'default_currency' => 'USD',
                'default_norm_profile_id' => $orgBNorm->id,
            ])
            ->assertSessionHasErrors('default_norm_profile_id');

        // Private equipment item belonging exclusively to Org B
        $orgBEquipment = EquipmentItem::create([
            'organization_id' => $orgB->id,
            'category' => 'pv_panel',
            'manufacturer' => 'SecretCorp',
            'model' => 'SC-550',
            'datasheet_reference' => 'DS-SC-550',
            'source_name' => 'Datasheet constructeur',
            'unit_price_usd' => 150,
            'unit_label' => 'pièce',
            'specs_json' => ['power_wp' => 550],
            'is_active' => true,
        ]);

        [$clientA, $projectA] = $this->createProjectFixture($orgA, $adminA);
        $quotationA = Quotation::create([
            'organization_id' => $orgA->id,
            'project_id' => $projectA->id,
            'client_id' => $clientA->id,
            'reference' => 'DEV-V2-001',
            'title' => 'Devis A',
            'status' => 'draft',
            'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2850,
            'exchange_rate_date' => now()->toDateString(),
        ]);

        // Admin A attempts to reference Org B's private equipment item in their quotation
        $this->actingAs($adminA)
            ->post(route('quotations.items.store', $quotationA), [
                'equipment_item_id' => $orgBEquipment->id,
                'category' => 'equipment',
                'description' => 'Tentative IDOR',
                'unit' => 'pièce',
                'quantity' => 2,
                'unit_price_usd' => 150,
            ])
            ->assertSessionHasErrors('equipment_item_id');
    }

    public function test_p1_viewer_cannot_generate_pdf_report_but_can_view_reports_index(): void
    {
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        $viewer = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $viewer->assignRole(RolePermissions::ROLE_VIEWER);

        [, $project] = $this->createProjectFixture($org, $engineer);

        $this->actingAs($viewer)
            ->get(route('reports.index'))
            ->assertOk();

        $this->actingAs($viewer)
            ->post(route('reports.generate'), [
                'project_id' => $project->id,
                'report_type' => 'full_study',
                'sections' => ['energy'],
            ])
            ->assertForbidden();
    }

    public function test_project_lifecycle_duplicate_archive_restore_private_visibility_and_variants(): void
    {
        [$org, $owner] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        $peer = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $peer->assignRole(RolePermissions::ROLE_ENGINEER);

        [, $privateProject, $building] = $this->createProjectFixture($org, $owner, 'private');

        // Peer engineer cannot open a private project owned by someone else
        $this->actingAs($peer)
            ->get(route('projects.show', $privateProject))
            ->assertForbidden();

        // Owner can open, duplicate, add variant, archive & restore
        $this->actingAs($owner)
            ->get(route('projects.show', $privateProject))
            ->assertOk();

        $this->actingAs($owner)
            ->post(route('projects.duplicate', $privateProject))
            ->assertRedirect();

        $this->assertDatabaseCount('projects', 2);

        $this->actingAs($owner)
            ->post(route('projects.variants.store', $privateProject), [
                'name' => 'Variante Lithium 48V',
                'building_id' => $building->id,
                'notes' => 'Scénario autonomie 2 jours',
            ])
            ->assertRedirect();

        $variant = ProjectVariant::where('project_id', $privateProject->id)->first();
        $this->assertNotNull($variant);

        $this->actingAs($owner)
            ->delete(route('projects.variants.destroy', [$privateProject, $variant]))
            ->assertRedirect();
        $this->assertDatabaseCount('project_variants', 0);

        $this->actingAs($owner)
            ->post(route('projects.archive', $privateProject))
            ->assertRedirect();
        $this->assertNotNull($privateProject->fresh()->archived_at);

        $this->actingAs($owner)
            ->post(route('projects.restore', $privateProject))
            ->assertRedirect();
        $this->assertNull($privateProject->fresh()->archived_at);
    }

    public function test_charge_controller_mppt_study_and_standalone_calculators_work_end_to_end(): void
    {
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [, $project, $building] = $this->createProjectFixture($org, $engineer);

        $pvModule = EquipmentItem::where('category', 'pv_panel')->firstOrFail();

        $this->actingAs($engineer)
            ->post(route('projects.buildings.solar.charge-controller.run', [$project, $building]), [
                'panel_id' => $pvModule->id,
                'controller_type' => 'MPPT',
                'battery_bus_voltage_v' => 48,
                'panels_per_string' => 3,
                'parallel_strings' => 2,
                'safety_factor' => 1.25,
            ])
            ->assertRedirect();

        $run = CalculationRun::where('building_id', $building->id)
            ->where('module_type', 'charge_controller')
            ->first();
        $this->assertNotNull($run);
        $this->assertSame(\App\Engine\Support\EngineVersion::CURRENT, $run->engine_version);
        $this->assertNotEmpty($run->formulas_json);

        // Standalone calculators page + calculations (DC, AC 1~, AC 3~, Unit conversion)
        $this->actingAs($engineer)
            ->get(route('calculators.index'))
            ->assertOk();

        $calcResp = $this->actingAs($engineer)
            ->postJson(route('calculators.run'), [
                'calculator' => 'ac_1p',
                'params' => [
                    'voltage_v' => 230,
                    'power_w' => 3000,
                    'power_factor' => 0.9,
                    'length_m' => 25,
                    'conductor_material' => 'Cu',
                    'insulation_type' => 'XLPE',
                    'installation_method' => 'C',
                    'ambient_temp_c' => 30,
                    'grouping_circuits_count' => 1,
                ],
            ])
            ->assertOk()
            ->assertJsonStructure(['outputs' => ['line_current_a', 'active_power_w', 'apparent_power_va', 'cable'], 'formulas']);
        $this->assertContains($calcResp->json('status'), ['valid', 'valid_with_warnings']);

        $this->actingAs($engineer)
            ->postJson(route('calculators.run'), [
                'calculator' => 'unit_convert',
                'params' => [
                    'value' => 1500,
                    'from_unit' => 'W',
                    'to_unit' => 'kW',
                ],
            ])
            ->assertOk()
            ->assertJsonPath('outputs.converted', 1.5);
    }

    public function test_quotation_line_edit_excel_exports_and_style_guide_are_functional(): void
    {
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [$client, $project] = $this->createProjectFixture($org, $engineer);

        $quotation = Quotation::create([
            'organization_id' => $org->id,
            'project_id' => $project->id,
            'client_id' => $client->id,
            'reference' => 'DEV-EDIT-001',
            'title' => 'Devis Edit Test',
            'status' => 'draft',
            'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2850,
            'exchange_rate_date' => now()->toDateString(),
            'tax_pct' => 16,
        ]);

        $item = QuotationItem::create([
            'quotation_id' => $quotation->id,
            'category' => 'equipment',
            'description' => 'Câble PV 6mm²',
            'unit' => 'm',
            'quantity' => 50,
            'unit_price_usd' => 0,
            'line_total_usd' => 0,
        ]);

        // Update $0 BOM item price via PUT /quotations/{q}/items/{i}
        $this->actingAs($engineer)
            ->put(route('quotations.items.update', [$quotation, $item]), [
                'category' => 'equipment',
                'description' => 'Câble PV 6mm² H1Z2Z2-K',
                'unit' => 'm',
                'quantity' => 50,
                'unit_price_usd' => 2.5,
            ])
            ->assertRedirect();

        $item->refresh();
        $quotation->refresh();
        $this->assertEquals(125.0, (float) $item->line_total_usd);
        $this->assertGreaterThan(125.0, (float) $quotation->total_ttc_usd);

        // Excel XML exports for Project & Quotation
        $this->actingAs($engineer)
            ->get(route('projects.export.excel', $project))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.ms-excel; charset=UTF-8');

        $this->actingAs($engineer)
            ->get(route('quotations.export.excel', $quotation))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.ms-excel; charset=UTF-8');

        // Design system style-guide route
        $this->actingAs($engineer)
            ->get(route('style-guide'))
            ->assertOk();
    }
}
