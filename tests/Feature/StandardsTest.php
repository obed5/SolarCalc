<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Support\EngineResult;
use App\Engine\Support\NormProfileData;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class StandardsTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Building $building;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $org = Organization::create(['name' => 'Bureau', 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
        $this->user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $this->user->assignRole(RolePermissions::ROLE_ENGINEER);
        $client = Client::create(['organization_id' => $org->id, 'type' => 'company', 'name' => 'Client', 'country' => 'RD Congo']);
        $project = Project::create(['organization_id' => $org->id, 'client_id' => $client->id, 'reference' => 'SC-T', 'name' => 'Maison', 'status' => 'in_study', 'country' => 'RD Congo']);
        $this->building = Building::create([
            'project_id' => $project->id, 'code' => 'BAT-01', 'name' => 'Maison', 'usage_type' => 'residential', 'system_type' => 'hybrid',
            'phase_type' => 'single_phase', 'nominal_voltage_v' => 230, 'frequency_hz' => 50, 'earthing_system' => 'TT', 'shading_loss_pct' => 0,
        ]);
    }

    private function save(string $module, ?NormProfileData $norm = null): CalculationRun
    {
        $result = new EngineResult($module, 'valid', [], [], [], [], [], [], [], []);

        return app(StudyRunnerService::class)->persistRun($this->building, $result, $this->user, $norm);
    }

    public function test_book_and_its_pdf_are_available_to_signed_in_users(): void
    {
        $this->get('/standards')->assertRedirect('/login');

        $this->actingAs($this->user)->get('/standards')->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('Standards/Index')->has('standards.0.points')->has('calculations.0.standards.0.code'));
        $pdf = $this->get('/standards/pdf?mode=download')->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF', (string) $pdf->getContent());
    }

    public function test_saved_sizing_keeps_its_standards(): void
    {
        $run = $this->save('video_surveillance');
        $this->assertContains('IEC 62676-4', array_column($run->fresh()->norm_profile_snapshot_json['standards'], 'code'));

        $french = $this->save('pv_sizing', new NormProfileData(code: 'FR-NFC15100'));
        $this->assertContains('UTE C 15-712-2', array_column($french->fresh()->toArray()['standards'], 'code'));

        // Calcul enregistré avant le livre des normes.
        $old = $this->save('battery_sizing');
        $old->forceFill(['norm_profile_snapshot_json' => null])->save();
        $this->assertContains('IEC 61427-1', array_column($old->fresh()->standards, 'code'));
    }

    public function test_sizing_without_a_declared_standard_is_refused(): void
    {
        $this->assertSame([], $this->save('financial_analysis')->standards);

        $this->expectException(\LogicException::class);
        $this->save('calcul_inconnu');
    }

    public function test_quick_calculators_return_their_standards(): void
    {
        $res = $this->actingAs($this->user)->postJson('/calculators/run', [
            'calculator' => 'earthing_rcd', 'params' => ['soil_resistivity' => 100],
        ])->assertOk();
        $this->assertContains('IEC 60364-4-41', array_column($res->json('standards'), 'code'));
    }
}
