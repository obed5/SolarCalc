<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Phase5ElectricalEditorTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    private function createContext(string $role = RolePermissions::ROLE_ENGINEER): array
    {
        $org = Organization::create([
            'name' => 'Bureau CAO '.uniqid(),
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        $client = Client::create([
            'organization_id' => $org->id,
            'type' => 'company',
            'name' => 'Client CAO',
            'country' => 'RD Congo',
        ]);
        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'reference' => 'SC-CAO-'.rand(100, 999),
            'name' => 'Projet CAO',
            'status' => 'in_study',
            'country' => 'RD Congo',
        ]);
        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'BAT-01',
            'name' => 'Atelier',
            'usage_type' => 'industrial',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
        ]);

        return [$user, $project, $building];
    }

    public function test_engineer_can_create_save_versions_reopen_and_export_pdf_of_diagram(): void
    {
        [$engineer, $project, $building] = $this->createContext();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/diagrams", [
                'title' => 'Schéma Unifilaire TGBT',
                'diagram_type' => 'single_line',
            ])
            ->assertRedirect();

        $diagram = Diagram::where('building_id', $building->id)->firstOrFail();
        $this->assertSame(1, $diagram->current_version_number);

        $docPayload = [
            'schemaVersion' => '1.0',
            'mode' => 'single_line',
            'metadata' => ['title' => 'Schéma Unifilaire TGBT', 'gridSize' => 20],
            'layers' => [],
            'nodes' => [
                ['id' => 'n1', 'symbolType' => 'pv_array', 'designation' => 'PV1', 'label' => 'Champ PV', 'x' => 100, 'y' => 100, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => []],
            ],
            'wires' => [],
            'annotations' => [],
            'architecture' => ['walls' => [], 'rooms' => [], 'openings' => []],
        ];

        $svgSnapshot = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect x="10" y="10" width="100" height="60" fill="none" stroke="#000"/></svg>';

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}/versions", [
                'document_json' => $docPayload,
                'netlist_json' => ['connections' => [], 'warnings' => []],
                'bom_extract_json' => [['symbolType' => 'pv_array', 'quantity' => 1]],
                'svg_snapshot' => $svgSnapshot,
                'change_note' => 'Ajout champ PV1',
            ])
            ->assertRedirect();

        $diagram->refresh();
        $this->assertSame(2, $diagram->current_version_number);
        $this->assertSame(2, $diagram->versions()->count());

        // Reopen both v1 and v2
        $this->actingAs($engineer)
            ->get("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}?version=1")
            ->assertOk();
        $this->actingAs($engineer)
            ->get("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}?version=2")
            ->assertOk();

        // Export real PDF binary
        $pdfResp = $this->actingAs($engineer)
            ->get("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}/export/pdf?version=2");

        $pdfResp->assertOk();
        $pdfResp->assertHeader('content-type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', $pdfResp->getContent());
        $this->assertStringStartsWith('attachment;', (string) $pdfResp->headers->get('Content-Disposition'));

        $inline = $this->actingAs($engineer)
            ->get("/projects/{$project->id}/buildings/{$building->id}/diagrams/{$diagram->id}/export/pdf?version=2&mode=inline");
        $inline->assertOk();
        $this->assertStringStartsWith('inline;', (string) $inline->headers->get('Content-Disposition'));
    }

    public function test_viewer_cannot_save_diagram_version_and_cross_org_is_blocked(): void
    {
        [$engineerA, $projectA, $buildingA] = $this->createContext(RolePermissions::ROLE_ENGINEER);
        [$engineerB] = $this->createContext(RolePermissions::ROLE_ENGINEER);

        $viewerA = User::factory()->create(['organization_id' => $engineerA->organization_id, 'is_active' => true]);
        $viewerA->assignRole(RolePermissions::ROLE_VIEWER);

        $this->actingAs($engineerA)->post("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams", [
            'title' => 'Plan Archi RDC',
            'diagram_type' => 'architectural_plan',
        ]);
        $diagram = Diagram::firstOrFail();

        // Viewer in same org can read, cannot edit
        $this->actingAs($viewerA)->get("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams/{$diagram->id}")->assertOk();
        $this->actingAs($viewerA)->post("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams/{$diagram->id}/versions", [
            'document_json' => ['schemaVersion' => '1.0'],
        ])->assertForbidden();

        // Engineer from Org B is completely blocked
        $this->actingAs($engineerB)->get("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams/{$diagram->id}")->assertForbidden();
    }

    public function test_architectural_floorplan_underlay_upload_is_isolated_by_organization(): void
    {
        Storage::fake('local');

        [$engineerA, $projectA, $buildingA] = $this->createContext(RolePermissions::ROLE_ENGINEER);
        [$engineerB] = $this->createContext(RolePermissions::ROLE_ENGINEER);

        $this->actingAs($engineerA)->post("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams", [
            'title' => 'Appartements Kolwezi RDC',
            'diagram_type' => 'architectural_plan',
        ]);
        $diagram = Diagram::where('building_id', $buildingA->id)->firstOrFail();

        $fakePlanPng = UploadedFile::fake()->image('plan_rdc.png', 1200, 800);

        $uploadResp = $this->actingAs($engineerA)->post(
            "/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams/{$diagram->id}/underlay",
            ['file' => $fakePlanPng]
        );

        $uploadResp->assertOk();
        $uploadResp->assertJsonStructure(['url', 'filename', 'mime']);

        // Same org engineer can retrieve underlay
        $this->actingAs($engineerA)
            ->get("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams/{$diagram->id}/underlay")
            ->assertOk();

        // Cross-org user is strictly denied access to the client floorplan
        $this->actingAs($engineerB)
            ->get("/projects/{$projectA->id}/buildings/{$buildingA->id}/diagrams/{$diagram->id}/underlay")
            ->assertForbidden();
    }
}
