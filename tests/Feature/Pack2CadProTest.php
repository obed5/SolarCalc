<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalCalculations\Models\ElectricalCircuit;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Pack2CadProTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    public function test_auto_generate_single_line_from_building_studies_and_sync_diagram_bom_to_quotation(): void
    {
        $org = Organization::create([
            'name' => 'Org Pack2',
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $engineer = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $engineer->assignRole(RolePermissions::ROLE_ENGINEER);

        $client = Client::create([
            'organization_id' => $org->id,
            'type' => 'company',
            'name' => 'Client Pack2',
            'country' => 'RD Congo',
        ]);
        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'reference' => 'SC-PK2-001',
            'name' => 'Immeuble Appartements Kolwezi',
            'status' => 'in_study',
            'country' => 'RD Congo',
        ]);
        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'RDC-01',
            'name' => 'Appartements RDC',
            'usage_type' => 'residential',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
        ]);

        ElectricalCircuit::create([
            'building_id' => $building->id,
            'code' => 'C-SEJ-01',
            'name' => 'Prises Séjour',
            'circuit_type' => 'socket',
            'phase_assignment' => 'L1',
            'voltage_v' => 230,
            'power_w' => 2400,
            'power_factor' => 0.9,
            'length_m' => 22,
            'conductor_material' => 'Cu',
            'insulation_type' => 'XLPE',
            'installation_method' => 'C',
            'ambient_temp_c' => 30,
            'grouping_circuits_count' => 1,
            'calculated_section_mm2' => 2.5,
            'calculated_current_a' => 11.6,
            'calculated_vdrop_pct' => 1.85,
        ]);

        // 1. Create diagram & auto-generate single-line schematic from building studies
        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/diagrams", [
            'title' => 'Unifilaire RDC',
            'diagram_type' => 'single_line',
        ])->assertRedirect();

        $diagram = Diagram::where('building_id', $building->id)->firstOrFail();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}/auto-generate")
            ->assertRedirect();

        $diagram->refresh();
        $this->assertSame(2, $diagram->current_version_number);
        $v2 = $diagram->versions()->where('version_number', 2)->firstOrFail();
        $this->assertGreaterThanOrEqual(10, count($v2->document_json['nodes'])); // 9 core + C-SEJ-01 breaker

        // 2. Save a version with calibrated cableTotals + architectural BOM and sync into Quotation
        $this->actingAs($engineer)->post("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}/versions", [
            'document_json' => $v2->document_json,
            'netlist_json' => [
                'connections' => [],
                'cableTotals' => [
                    ['cableSpec' => '3G2.5 mm² Cu XLPE', 'domain' => 'AC_1P', 'totalMeters' => 45.0, 'segmentsCount' => 3],
                ],
                'warnings' => [],
            ],
            'bom_extract_json' => [
                ['symbolType' => 'archi_socket', 'name' => 'Prise 2P+T', 'quantity' => 14],
            ],
            'change_note' => 'Implantation prises & métré câbles',
        ])->assertRedirect();

        $this->actingAs($engineer)->post('/quotations', [
            'project_id' => $project->id,
            'title' => 'Devis Immeuble RDC',
            'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2850,
            'auto_populate_bom' => false,
        ])->assertRedirect();

        $quotation = Quotation::where('project_id', $project->id)->firstOrFail();

        $this->actingAs($engineer)
            ->post("/quotations/{$quotation->id}/sync-diagram-bom")
            ->assertRedirect();

        // Must have imported Prise 2P+T (14 pcs) AND 3G2.5 mm² Cu XLPE (ceil(45 * 1.10) = 50 m)
        $this->assertDatabaseHas('quotation_items', [
            'quotation_id' => $quotation->id,
            'description' => '[RDC-01 / Unifilaire RDC] Prise 2P+T',
            'quantity' => 14,
            'unit' => 'pièce',
        ]);
        $this->assertDatabaseHas('quotation_items', [
            'quotation_id' => $quotation->id,
            'description' => '[RDC-01 / Unifilaire RDC] Métré câble : 3G2.5 mm² Cu XLPE',
            'quantity' => 50,
            'unit' => 'mètre',
        ]);
    }
}
