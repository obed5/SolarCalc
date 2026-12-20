<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationConsistencyService;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\NormProfileSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class QuickSizingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(NormProfileSeeder::class);
        $this->seed(DemoCatalogSeeder::class);
    }

    private function user(string $role): User
    {
        $org = Organization::create(['name' => 'Rapide '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $panel = EquipmentItem::where('category', 'pv_panel')->orderByDesc('id')->firstOrFail();

        return [
            'client_name' => 'Famille Mbuyi',
            'client_phone' => '+243000000000',
            'project_name' => 'Maison Mbuyi',
            'city' => 'Lubumbashi',
            'country' => 'RD Congo',
            'usage_type' => 'residential',
            'hsp_hours_per_day' => 4.5,
            'site_temp_min_c' => 8,
            'site_temp_max_c' => 35,
            'consumption_mode' => 'appliances',
            'appliances' => [
                ['name' => 'Réfrigérateur', 'category' => 'cooling', 'rated_power_w' => 150, 'quantity' => 1, 'daily_hours' => 24, 'utilization_factor' => 0.35, 'startup_factor' => 5, 'period' => 'all'],
                ['name' => 'Ampoules LED', 'category' => 'lighting', 'rated_power_w' => 10, 'quantity' => 8, 'daily_hours' => 6, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
                ['name' => 'Télévision', 'category' => 'it_office', 'rated_power_w' => 80, 'quantity' => 1, 'daily_hours' => 5, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
            ],
            'system_type' => 'off_grid',
            'phase_type' => 'single_phase',
            'panel_id' => $panel->id,
            'autonomy_days' => 1,
            'bus_voltage_v' => 48,
            'labor_cost_usd' => 300,
            'transport_cost_usd' => 50,
            'margin_pct' => 10,
            'tax_pct' => 16,
            'has_generator' => true,
            'fuel_price_per_liter' => 1.6,
        ];
    }

    public function test_preview_sizes_the_system_without_persisting_anything(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);

        $res = $this->actingAs($user)->postJson('/quick-sizing/preview', $this->payload())->assertOk();

        // 150 × 24 × 0,35 + 8 × 10 × 6 + 80 × 5 = 1 260 + 480 + 400 = 2 140 Wh/j
        $this->assertEqualsWithDelta(2.14, $res->json('energy.daily_energy_kwh'), 0.01);
        // Le démarrage du réfrigérateur (×5) doit être vu par l'onduleur
        $this->assertGreaterThan($res->json('energy.demand_power_w'), $res->json('energy.peak_startup_power_w'));
        $this->assertGreaterThan(0, $res->json('pv.panels'));
        $this->assertGreaterThan(0, $res->json('battery.modules'));
        $this->assertNotNull($res->json('inverter.layout'));
        $this->assertGreaterThanOrEqual($res->json('energy.peak_startup_power_w'), $res->json('inverter.surge_power_w'));
        $this->assertGreaterThan(0, $res->json('estimate.total_ttc_usd'));
        $this->assertNotNull($res->json('financial.payback_years') ?? $res->json('financial.npv'));

        $this->assertSame(0, Project::count());
        $this->assertSame(0, CalculationRun::count());

        // Ajustement manuel du nombre de panneaux
        $more = $this->actingAs($user)->postJson('/quick-sizing/preview', [...$this->payload(), 'panel_adjust' => 8])->assertOk();
        $this->assertGreaterThan($res->json('pv.panels'), $more->json('pv.panels'));
    }

    public function test_preview_validation_and_permissions(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $viewer = $this->user(RolePermissions::ROLE_VIEWER);

        $payload = $this->payload();
        unset($payload['hsp_hours_per_day']);
        $this->actingAs($user)->postJson('/quick-sizing/preview', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors('hsp_hours_per_day');

        $this->actingAs($viewer)->get('/quick-sizing')->assertForbidden();
        $this->actingAs($user)->get('/quick-sizing')->assertOk();
    }

    public function test_store_creates_project_studies_and_a_consistent_quotation(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $preview = $this->actingAs($user)->postJson('/quick-sizing/preview', $this->payload())->json();

        $this->actingAs($user)->post('/quick-sizing', $this->payload())->assertRedirect()->assertSessionHasNoErrors();

        $project = Project::where('organization_id', $user->organization_id)->firstOrFail();
        $this->assertSame('Maison Mbuyi', $project->name);
        $this->assertSame('Famille Mbuyi', $project->client->name);
        $building = $project->buildings()->firstOrFail();
        $this->assertSame(3, $building->appliances()->count());

        $modules = CalculationRun::where('building_id', $building->id)->pluck('module_type')->all();
        foreach (['energy_balance', 'pv_sizing', 'battery_sizing', 'compatibility', 'financial_analysis'] as $m) {
            $this->assertContains($m, $modules);
        }

        $quotation = Quotation::where('project_id', $project->id)->firstOrFail();
        $this->assertEqualsWithDelta($preview['estimate']['total_ttc_usd'], $quotation->total_ttc_usd, 0.02);

        $report = app(QuotationConsistencyService::class)->check($quotation);
        $this->assertSame(0, $report['counts']['error'], json_encode($report['checks'], JSON_UNESCAPED_UNICODE));
    }
}
