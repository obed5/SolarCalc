<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\EnergyConsumption\Models\Appliance;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Services\EquipmentWorkbook;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Services\ProjectService;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationConsistencyService;
use App\Domains\Reports\Models\Report;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LowVoltageTest extends TestCase
{
    use RefreshDatabase;

    private Organization $org;

    private Project $project;

    private Building $building;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->org = $this->organization();
        $client = Client::create(['organization_id' => $this->org->id, 'type' => 'company', 'name' => 'Hôtel Test', 'country' => 'RD Congo']);
        $this->project = Project::create([
            'organization_id' => $this->org->id, 'client_id' => $client->id, 'reference' => 'SC-'.uniqid(),
            'name' => 'Caméras', 'status' => 'in_study', 'activity' => 'low_voltage', 'country' => 'RD Congo',
        ]);
        $this->building = Building::create([
            'project_id' => $this->project->id, 'code' => 'BAT-01', 'name' => 'Hôtel', 'usage_type' => 'commercial', 'system_type' => 'hybrid',
            'phase_type' => 'single_phase', 'nominal_voltage_v' => 230, 'frequency_hz' => 50, 'earthing_system' => 'TT', 'shading_loss_pct' => 0,
        ]);
    }

    private function organization(): Organization
    {
        return Organization::create(['name' => 'Bureau '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
    }

    private function user(string $role, ?Organization $org = null): User
    {
        $user = User::factory()->create(['organization_id' => ($org ?? $this->org)->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $specs */
    private function item(string $category, array $specs = [], ?float $price = 50, string $unit = 'pièce', ?Organization $org = null): EquipmentItem
    {
        return EquipmentItem::create([
            'organization_id' => ($org ?? $this->org)->id, 'category' => $category, 'manufacturer' => 'Test', 'model' => 'M-'.uniqid(),
            'datasheet_reference' => 'DS', 'source_name' => 'Test', 'unit_label' => $unit, 'unit_price_usd' => $price,
            'is_active' => true, 'is_demo' => false, 'specs_json' => $specs,
        ]);
    }

    private function url(string $suffix = ''): string
    {
        return "/projects/{$this->project->id}/buildings/{$this->building->id}/low-voltage{$suffix}";
    }

    /** @return array<string, mixed> */
    private function videoPayload(array $camera = [], array $rest = []): array
    {
        return $rest + [
            'technology' => 'ip',
            'cameras' => [$camera + ['name' => 'Parking', 'quantity' => 8, 'bitrate_mbps' => 4, 'hours_per_day' => 24, 'power_w' => 6, 'avg_cable_m' => 30]],
            'retention_days' => 30, 'storage_margin_pct' => 0, 'disk_size_tb' => 4, 'recorder_power_w' => 20, 'switch_poe_ports' => 8,
            'switch_power_w' => 10, 'power_reserve_pct' => 20, 'power_supply_current_a' => 5, 'cable_slack_pct' => 0,
        ];
    }

    /** @return array<string, mixed> */
    private function quotationPayload(): array
    {
        return [
            'project_id' => $this->project->id, 'title' => 'Devis caméras', 'display_currency' => 'USD', 'exchange_rate_usd_cdf' => 2800,
            'labor_cost_usd' => 0, 'transport_cost_usd' => 0, 'margin_pct' => 0, 'discount_pct' => 0, 'tax_pct' => 16, 'auto_populate_bom' => true,
        ];
    }

    public function test_video_study_feeds_the_energy_balance_without_touching_other_appliances(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        Appliance::create([
            'building_id' => $this->building->id, 'name' => 'Pompe', 'category' => 'motor', 'load_type' => 'AC', 'rated_power_w' => 750, 'voltage_v' => 230,
            'power_factor' => 0.8, 'startup_factor' => 3, 'quantity' => 1, 'daily_hours' => 4, 'usage_days_per_week' => 7, 'utilization_factor' => 1,
            'simultaneity_factor' => 1, 'priority' => 'normal',
        ]);

        $this->actingAs($user)->post($this->url('/video_surveillance'), $this->videoPayload())
            ->assertSessionHasNoErrors()->assertRedirect($this->url('?tab=video_surveillance'));
        $run = CalculationRun::where('building_id', $this->building->id)->where('module_type', 'video_surveillance')->firstOrFail();
        $this->assertSame(3, $run->outputs_json['disk_count']);

        $this->actingAs($user)->post($this->url('/video_surveillance/energy'))->assertSessionHas('success');
        $this->actingAs($user)->post($this->url('/video_surveillance/energy'));
        $rows = $this->building->appliances()->where('source_module', 'video_surveillance')->get();
        $this->assertCount(3, $rows);
        $this->assertSame(4, $this->building->appliances()->count());
        $this->assertEqualsWithDelta($run->outputs_json['total_power_w'], $rows->sum(fn ($a) => $a->quantity * $a->rated_power_w), 0.01);
        $this->actingAs($user)->post("/projects/{$this->project->id}/buildings/{$this->building->id}/energy/run")->assertSessionHasNoErrors();
        $this->assertTrue(CalculationRun::where('building_id', $this->building->id)->where('module_type', 'energy_balance')->exists());

        $this->actingAs($user)->get($this->url('?tab=video_surveillance'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('LowVoltage/Show')
            ->where('runs.video_surveillance.version_number', 1)
            ->where('syncedModules', ['video_surveillance']));
    }

    public function test_each_security_system_is_calculated(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        foreach (['access_control', 'intrusion_alarm', 'intercom', 'fire_detection'] as $system) {
            $this->actingAs($user)->post($this->url("/{$system}"), $this->securityPayload())->assertSessionHasNoErrors()->assertRedirect();
            $this->assertTrue(CalculationRun::where('module_type', $system)->where('is_current', true)->exists(), $system);
        }
        $this->actingAs($user)->post($this->url('/unknown'), $this->securityPayload())->assertNotFound();
        $this->actingAs($user)->post($this->url('/access_control'), [])->assertSessionHasErrors(['devices', 'supply_voltage_v']);
    }

    /** @return array<string, mixed> */
    private function securityPayload(array $rest = []): array
    {
        return $rest + [
            'devices' => [['name' => 'Appareil', 'quantity' => 4, 'points' => 1, 'standby_ma' => 100, 'alarm_ma' => 200, 'avg_cable_m' => 10]],
            'panel_capacity' => 8, 'panel_standby_ma' => 100, 'supply_voltage_v' => 12, 'standby_hours' => 12, 'alarm_minutes' => 15,
            'battery_unit_ah' => 7, 'cable_slack_pct' => 10,
        ];
    }

    public function test_quotation_is_filled_from_the_study(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $camera = $this->item('camera', ['consumption_w' => 6], 80);
        $roll = $this->item('cable', ['roll_length_m' => 100], 60, 'rouleau 100 m');
        $payload = $this->videoPayload(['equipment_item_id' => $camera->id], ['equipment_ids' => ['cable' => $roll->id]]);
        $this->actingAs($user)->post($this->url('/video_surveillance'), $payload)->assertSessionHasNoErrors();
        $this->actingAs($user)->post('/quotations', $this->quotationPayload())->assertSessionHasNoErrors();

        $quotation = Quotation::where('project_id', $this->project->id)->with('items')->firstOrFail();
        $line = $quotation->items->firstWhere('equipment_item_id', $camera->id);
        $this->assertEquals(8, $line->quantity);
        $this->assertEquals(640, $line->line_total_usd);
        // 240 m de câble vendus en rouleaux de 100 m.
        $this->assertEquals(3, $quotation->items->firstWhere('equipment_item_id', $roll->id)->quantity);
        $this->assertEquals(640 + 180, $quotation->subtotal_equipment_usd);
        $this->assertEquals(0, $quotation->items->first(fn ($i) => str_contains($i->description, 'Disque dur'))->unit_price_usd);

        $codes = fn (): array => array_column(app(QuotationConsistencyService::class)->check($quotation->fresh())['checks'], 'code');
        $this->assertContains('LOW_VOLTAGE_OK', $codes());
        $this->assertNotContains('NO_STUDY', $codes());
        $this->assertNotContains('INVERTER_MISSING', $codes());
        $line->update(['quantity' => 6]);
        $this->assertContains('LOW_VOLTAGE_SHORT', $codes());
    }

    public function test_report_lists_the_low_voltage_equipment(): void
    {
        Storage::fake('local');
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $this->actingAs($user)->post($this->url('/video_surveillance'), $this->videoPayload())->assertSessionHasNoErrors();
        $this->actingAs($user)->post('/reports/generate', ['project_id' => $this->project->id, 'report_type' => 'full_study', 'sections' => ['low_voltage', 'warnings']])
            ->assertSessionHasNoErrors()->assertRedirect();

        $report = Report::where('project_id', $this->project->id)->firstOrFail();
        $this->assertSame(['low_voltage', 'warnings'], $report->included_sections_json);
        Storage::disk('local')->assertExists($report->file_path);
    }

    public function test_rights_and_organizations_are_respected(): void
    {
        $stranger = $this->user(RolePermissions::ROLE_ENGINEER, $this->organization());
        $this->actingAs($stranger)->get($this->url())->assertForbidden();
        $this->actingAs($stranger)->post($this->url('/video_surveillance'), $this->videoPayload())->assertForbidden();
        $this->actingAs($stranger)->post($this->url('/video_surveillance/energy'))->assertForbidden();

        $foreign = $this->item('camera', org: $this->organization());
        $wrongCategory = $this->item('battery');
        foreach ([$foreign, $wrongCategory] as $item) {
            $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))
                ->post($this->url('/video_surveillance'), $this->videoPayload(['equipment_item_id' => $item->id]))
                ->assertSessionHasErrors('cameras.0.equipment_item_id');
        }
        $this->assertSame(0, CalculationRun::count());
    }

    public function test_activity_is_filtered_validated_and_duplicated(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $energy = Project::create([
            'organization_id' => $this->org->id, 'client_id' => $this->project->client_id, 'reference' => 'SC-E', 'name' => 'Solaire', 'status' => 'in_study', 'country' => 'RD Congo',
        ]);
        $this->assertSame('energy', $energy->fresh()->activity);

        $total = fn (string $activity): int => $this->actingAs($user)->get("/projects?activity={$activity}")->viewData('page')['props']['projects']['total'];
        $this->assertSame([1, 1, 2], [$total('energy'), $total('low_voltage'), $total('')]);
        $energy->update(['activity' => 'mixed']);
        $this->assertSame([1, 2], [$total('energy'), $total('low_voltage')]);

        $this->actingAs($user)->post('/projects', ['client_id' => $energy->client_id, 'name' => 'X', 'status' => 'draft', 'country' => 'RDC', 'activity' => 'autre'])
            ->assertSessionHasErrors('activity');
        $this->assertSame('low_voltage', app(ProjectService::class)->duplicate($this->project, $user)->activity);
    }

    public function test_every_category_has_its_excel_sheet_and_accepts_an_empty_sheet(): void
    {
        $this->assertSame(EquipmentItem::CATEGORIES, array_keys(EquipmentWorkbook::SHEETS));

        $admin = $this->user(RolePermissions::ROLE_SUPER_ADMIN);
        $base = ['manufacturer' => 'Test', 'datasheet_reference' => 'DS', 'source_name' => 'Fiche', 'unit_label' => 'pièce'];
        $this->actingAs($admin)->post('/catalog', $base + ['category' => 'camera', 'model' => 'A', 'specs_json' => ['consumption_w' => '']])->assertSessionHasNoErrors();
        $this->actingAs($admin)->post('/catalog', $base + ['category' => 'camera', 'model' => 'B', 'specs_json' => ['consumption_w' => 'abc']])
            ->assertSessionHasErrors('specs_json.consumption_w');
        $this->assertSame(1, EquipmentItem::where('category', 'camera')->count());
    }
}
