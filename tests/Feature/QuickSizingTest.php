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

    public function test_incomplete_panel_datasheet_is_named_instead_of_a_generic_wiring_error(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        // Panneau importé sans Voc / Vmpp / Isc / Impp : aucune valeur ne doit être supposée.
        $panel = EquipmentItem::create([
            'organization_id' => null, 'category' => 'pv_panel', 'manufacturer' => 'Fournisseur', 'model' => 'PV-585 incomplet',
            'source_name' => 'test', 'datasheet_reference' => 'test', 'is_demo' => false, 'is_active' => true, 'unit_price_usd' => 150, 'unit_label' => 'pièce',
            'specs_json' => ['power_wp' => 585],
        ]);

        $res = $this->actingAs($user)->postJson('/quick-sizing/preview', [...$this->payload(), 'panel_id' => $panel->id])->assertOk();
        $messages = collect($res->json('issues'))->where('module', 'Onduleur')->pluck('message')->implode(' ');

        $this->assertStringContainsString('Fournisseur PV-585 incomplet', $messages);
        $this->assertStringContainsString('ne donne pas Voc, Vmpp, Isc, Impp', $messages);
        $this->assertStringNotContainsString('réduire le nombre de panneaux', $messages);
    }

    public function test_51_2_v_battery_is_accepted_on_a_48_v_system(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $battery = EquipmentItem::create([
            'organization_id' => null, 'category' => 'battery', 'manufacturer' => 'AAA', 'model' => 'LFP 51,2 V 100 Ah sans DoD',
            'source_name' => 'test', 'datasheet_reference' => 'test', 'is_demo' => false, 'is_active' => true, 'unit_price_usd' => 900, 'unit_label' => 'pièce',
            'specs_json' => ['chemistry' => 'LFP', 'nominal_voltage_v' => 51.2, 'capacity_ah' => 100, 'energy_kwh' => 5.12, 'max_charge_current_a' => 100, 'max_discharge_current_a' => 100],
        ]);

        $res = $this->actingAs($user)->postJson('/quick-sizing/preview', [...$this->payload(), 'battery_id' => $battery->id, 'dod_pct' => 80])->assertOk();
        $this->assertGreaterThan(0, $res->json('battery.modules'));
        $this->assertSame([], collect($res->json('issues'))->where('severity', 'error')->pluck('message')->all());

        // En automatique, une fiche sans DoD ne bloque pas le calcul : un modèle complet est préféré.
        $auto = $this->actingAs($user)->postJson('/quick-sizing/preview', $this->payload())->assertOk();
        $this->assertStringNotContainsString('sans DoD', $auto->json('battery.model'));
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

        // Messages de validation en français, avec le libellé du champ
        app()->setLocale('fr');
        $empty = [...$this->payload(), 'appliances' => []];
        $this->actingAs($user)->postJson('/quick-sizing/preview', $empty)
            ->assertStatus(422)
            ->assertJsonPath('errors.appliances.0', 'Ajoutez au moins un appareil à la liste, ou choisissez la saisie par facture d’électricité.');
        $noCity = $this->payload();
        unset($noCity['city']);
        $this->actingAs($user)->postJson('/quick-sizing/preview', $noCity)
            ->assertJsonPath('errors.city.0', 'Le champ ville est obligatoire.');

        $this->actingAs($viewer)->get('/quick-sizing')->assertForbidden();
        $this->actingAs($user)->get('/quick-sizing')->assertOk();
    }

    public function test_sizing_without_client_or_project_and_client_asked_only_when_saving(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $payload = $this->payload();
        unset($payload['client_name'], $payload['client_phone'], $payload['project_name']);

        // Calcul possible sans client ni projet, rien n'est créé
        $this->actingAs($user)->postJson('/quick-sizing/preview', $payload)->assertOk();
        $this->assertSame(0, Project::count());

        // Enregistrer le devis exige le client
        $this->actingAs($user)->post('/quick-sizing', $payload)->assertSessionHasErrors('client_name');
        $this->assertSame(0, Project::count());

        // Le nom du projet est proposé automatiquement s'il est vide
        $this->actingAs($user)->post('/quick-sizing', [...$payload, 'client_name' => 'Famille Kasongo'])->assertRedirect();
        $this->assertSame('Famille Kasongo — Lubumbashi', Project::firstOrFail()->name);
    }

    /** Lubumbashi, NASA POWER 2001-2025. */
    private const MONTHLY = [5.1274, 5.2634, 5.4751, 5.6438, 5.7391, 5.5584, 5.6981, 6.101, 6.4915, 6.4498, 5.8423, 5.2058];

    private const WORST_SOURCE = 'NASA POWER 2001-2025, Lubumbashi, mois le plus faible (janvier)';

    public function test_city_sunshine_keeps_the_annual_mean_and_simulates_month_by_month(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $payload = ['hsp_hours_per_day' => 5.12, 'hsp_monthly' => self::MONTHLY, 'solar_data_source' => self::WORST_SOURCE] + $this->payload();
        $this->actingAs($user)->post('/quick-sizing', $payload)->assertRedirect()->assertSessionHasNoErrors();

        $project = Project::where('organization_id', $user->organization_id)->firstOrFail();
        $building = $project->buildings()->firstOrFail();
        $this->assertSame(5.71, $project->site_hsp_annual);
        $this->assertSame('NASA POWER 2001-2025, Lubumbashi, moyenne annuelle', $project->solar_data_source);
        $this->assertEqualsWithDelta(self::MONTHLY, $project->site_hsp_monthly_json, 0.0001);

        // Le nombre de panneaux reste calculé sur le mois le plus faible, y compris dans l'étude détaillée.
        $pv = CalculationRun::where('building_id', $building->id)->where('module_type', 'pv_sizing')->firstOrFail();
        $this->assertEqualsWithDelta(5.12, $pv->inputs_json['hsp_hours_per_day'], 0.0001);
        $this->get("/projects/{$project->id}/buildings/{$building->id}/solar")->assertInertia(fn ($page) => $page
            ->where('sizingSolar.hsp', 5.12)
            ->where('sizingSolar.source', self::WORST_SOURCE));

        // La production annuelle suit la vraie moyenne, sans panneau en plus ; la rentabilité la reprend.
        $annual = $pv->outputs_json['installed_pv_wp'] * $pv->outputs_json['performance_ratio'] * 5.7174 * 0.365;
        $this->assertEqualsWithDelta($annual, $pv->outputs_json['estimated_annual_production_kwh'], $annual * 0.001);
        $worstOnly = $this->postJson('/quick-sizing/preview', ['hsp_monthly' => null] + $payload)->json('pv');
        $this->assertSame($worstOnly['required_panels'], $pv->outputs_json['panel_count']);
        $preview = $this->postJson('/quick-sizing/preview', $payload)->json();
        $this->assertGreaterThan($worstOnly['annual_production_kwh'] * 1.1, $preview['pv']['annual_production_kwh']);
        $fin = CalculationRun::where('building_id', $building->id)->where('module_type', 'financial_analysis')->firstOrFail();
        $this->assertEqualsWithDelta($preview['pv']['annual_production_kwh'], $fin->inputs_json['annual_pv_production_kwh'], 0.1);
        $this->assertEqualsWithDelta($preview['financial']['net_gain'], $fin->outputs_json['net_gain'], 0.5);
        $this->assertLessThanOrEqual($fin->outputs_json['annual_consumption_kwh'], $fin->outputs_json['cashflows'][0]['solar_kwh']);

        $simulate = function (string $horizon) use ($project, $building): CalculationRun {
            $this->post("/projects/{$project->id}/buildings/{$building->id}/simulation/run", ['horizon' => $horizon, 'initial_soc_pct' => 70])
                ->assertSessionHasNoErrors();

            return CalculationRun::where('building_id', $building->id)->where('module_type', 'hourly_simulation')->latest('id')->firstOrFail();
        };

        $year = $simulate('8760h');
        $kwp = $year->inputs_json['installed_pv_wp'] / 1000;
        $pr = $year->inputs_json['performance_ratio'];
        $summary = $year->outputs_json['monthly_summary'];
        $this->assertEqualsWithDelta($kwp * $pr * self::MONTHLY[0] * 31, $summary[0]['pv_kwh'], 1.0);
        $this->assertEqualsWithDelta($kwp * $pr * self::MONTHLY[8] * 30, $summary[8]['pv_kwh'], 1.0);
        $this->assertContains('MONTHLY_HSP', array_column($year->assumptions_json, 'code'));

        $day = $simulate('24h');
        $this->assertEqualsWithDelta(5.12, $day->inputs_json['hsp_hours_per_day'], 0.0001);
    }

    public function test_battery_efficiency_of_the_datasheet_drives_the_storage_need(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $battery = EquipmentItem::where('category', 'battery')->where('specs_json->nominal_voltage_v', 48)->firstOrFail();
        $required = function (?float $efficiency, string $key = 'efficiency_pct') use ($user, $battery): array {
            $specs = array_diff_key($battery->specs_json, ['efficiency_pct' => 1, 'round_trip_efficiency_pct' => 1]);
            $battery->update(['specs_json' => $efficiency === null ? $specs : [...$specs, $key => $efficiency]]);

            return $this->actingAs($user)->postJson('/quick-sizing/preview', ['battery_id' => $battery->id] + $this->payload())->assertOk()->json();
        };

        $at95 = $required(95);
        $at80 = $required(80);
        $this->assertEqualsWithDelta($at95['battery']['required_kwh'] * 95 / 80, $at80['battery']['required_kwh'], 0.01);
        $this->assertEqualsWithDelta($at80['battery']['required_kwh'], $required(80, 'round_trip_efficiency_pct')['battery']['required_kwh'], 0.001);
        $this->assertStringNotContainsString('Rendement non indiqué', implode(' ', $at80['notes']));

        // Fiche muette : 95 % supposé, et signalé.
        $unknown = $required(null);
        $this->assertEqualsWithDelta($at95['battery']['required_kwh'], $unknown['battery']['required_kwh'], 0.001);
        $this->assertStringContainsString('Rendement non indiqué sur la fiche de la batterie : 95 % supposé', implode(' ', $unknown['notes']));
    }

    public function test_hand_typed_sunshine_drops_monthly_values_of_the_city(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $payload = ['hsp_hours_per_day' => 4.5, 'hsp_monthly' => self::MONTHLY] + $this->payload();
        $this->actingAs($user)->post('/quick-sizing', $payload)->assertSessionHasNoErrors();

        $project = Project::where('organization_id', $user->organization_id)->firstOrFail();
        $this->assertSame(4.5, $project->site_hsp_annual);
        $this->assertNull($project->site_hsp_monthly_json);

        $this->postJson('/quick-sizing/preview', ['hsp_monthly' => [5, 5]] + $this->payload())
            ->assertJsonValidationErrors('hsp_monthly');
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
