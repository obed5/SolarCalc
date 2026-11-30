<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Models\User;
use Database\Seeders\NormProfileSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Phase3FoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(NormProfileSeeder::class);
    }

    private function createOrgUser(string $role, ?Organization $org = null): User
    {
        $organization = $org ?? Organization::create([
            'name' => 'Org '.uniqid(),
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

    public function test_guest_is_redirected_to_login(): void
    {
        $this->get('/dashboard')->assertRedirect('/login');
        $this->get('/projects')->assertRedirect('/login');
    }

    public function test_engineer_can_create_client_project_and_multiple_buildings(): void
    {
        $engineer = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);

        $this->actingAs($engineer)
            ->post('/clients', [
                'type' => 'company',
                'name' => 'Industrie Katanga SA',
                'country' => 'RD Congo',
                'city' => 'Lubumbashi',
            ])
            ->assertRedirect('/clients');

        $client = Client::where('name', 'Industrie Katanga SA')->firstOrFail();
        $this->assertSame($engineer->organization_id, $client->organization_id);

        $this->actingAs($engineer)
            ->post('/projects', [
                'client_id' => $client->id,
                'name' => 'Centrale Hybride 120 kWc',
                'status' => 'in_study',
                'country' => 'RD Congo',
                'city' => 'Lubumbashi',
                'site_hsp_annual' => 5.4,
                'site_temp_min_c' => 8,
                'site_temp_max_c' => 36,
                'solar_data_source' => 'PVGIS 5.2 SARAH2',
            ])
            ->assertRedirect();

        $project = Project::where('name', 'Centrale Hybride 120 kWc')->firstOrFail();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings", [
                'name' => 'Halle Production A',
                'usage_type' => 'industrial',
                'system_type' => 'hybrid',
                'phase_type' => 'three_phase',
                'nominal_voltage_v' => 400,
                'frequency_hz' => 50,
                'earthing_system' => 'TN-S',
            ])
            ->assertRedirect();

        $this->actingAs($engineer)
            ->post("/projects/{$project->id}/buildings", [
                'name' => 'Bureaux Administratifs',
                'usage_type' => 'commercial',
                'system_type' => 'on_grid',
                'phase_type' => 'single_phase',
                'nominal_voltage_v' => 230,
                'frequency_hz' => 50,
                'earthing_system' => 'TT',
            ])
            ->assertRedirect();

        $this->assertSame(2, $project->buildings()->count());
        $this->assertDatabaseHas('activity_logs', [
            'organization_id' => $engineer->organization_id,
            'action' => 'project.created',
        ]);
    }

    public function test_project_requires_solar_data_source_when_hsp_is_provided(): void
    {
        $engineer = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);
        $client = Client::create([
            'organization_id' => $engineer->organization_id,
            'type' => 'company',
            'name' => 'Client Source Test',
            'country' => 'RD Congo',
        ]);

        $this->actingAs($engineer)
            ->post('/projects', [
                'client_id' => $client->id,
                'name' => 'Projet sans source',
                'status' => 'draft',
                'country' => 'RD Congo',
                'site_hsp_annual' => 5.1,
                'solar_data_source' => '',
            ])
            ->assertSessionHasErrors('solar_data_source');
    }

    public function test_viewer_cannot_mutate_clients_projects_or_buildings(): void
    {
        $org = Organization::create([
            'name' => 'Bureau A',
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $viewer = $this->createOrgUser(RolePermissions::ROLE_VIEWER, $org);
        $client = Client::create([
            'organization_id' => $org->id,
            'type' => 'company',
            'name' => 'Client Lecture Seule',
            'country' => 'RD Congo',
        ]);
        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'reference' => 'SC-TEST-001',
            'name' => 'Projet Lecture',
            'status' => 'draft',
            'country' => 'RD Congo',
        ]);

        $this->actingAs($viewer)->get('/projects')->assertOk();
        $this->actingAs($viewer)->get("/projects/{$project->id}")->assertOk();

        $this->actingAs($viewer)->post('/clients', [
            'type' => 'company',
            'name' => 'Interdit',
            'country' => 'RD Congo',
        ])->assertForbidden();

        $this->actingAs($viewer)->delete("/projects/{$project->id}")->assertForbidden();
    }

    public function test_strict_multi_tenant_isolation_blocks_cross_organization_access(): void
    {
        $engineerA = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);
        $engineerB = $this->createOrgUser(RolePermissions::ROLE_ENGINEER);

        $clientA = Client::create([
            'organization_id' => $engineerA->organization_id,
            'type' => 'company',
            'name' => 'Client Confidentiel Org A',
            'country' => 'RD Congo',
        ]);
        $projectA = Project::create([
            'organization_id' => $engineerA->organization_id,
            'client_id' => $clientA->id,
            'reference' => 'SC-ORGA-001',
            'name' => 'Projet Confidentiel A',
            'status' => 'in_study',
            'country' => 'RD Congo',
        ]);
        $buildingA = Building::create([
            'project_id' => $projectA->id,
            'code' => 'BAT-01',
            'name' => 'Bloc A',
            'usage_type' => 'industrial',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
        ]);

        // Engineer B cannot read, modify, or delete Org A resources
        $this->actingAs($engineerB)->get("/projects/{$projectA->id}")->assertForbidden();
        $this->actingAs($engineerB)->get("/projects/{$projectA->id}/buildings/{$buildingA->id}")->assertForbidden();
        $this->actingAs($engineerB)->delete("/clients/{$clientA->id}")->assertForbidden();

        // Engineer B cannot attach a new project to Org A's client
        $this->actingAs($engineerB)->post('/projects', [
            'client_id' => $clientA->id,
            'name' => 'Tentative IDOR',
            'status' => 'draft',
            'country' => 'RD Congo',
        ])->assertSessionHasErrors('client_id');
    }
}
