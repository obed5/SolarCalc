<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationConsistencyService;
use App\Domains\Reports\Models\Report;
use App\Domains\Reports\Services\ReportService;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class RoomElectricalTest extends TestCase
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
        $client = Client::create(['organization_id' => $this->org->id, 'type' => 'company', 'name' => 'Client Test', 'country' => 'RD Congo']);
        $this->project = Project::create([
            'organization_id' => $this->org->id, 'client_id' => $client->id, 'reference' => 'SC-'.uniqid(),
            'name' => 'Maison', 'status' => 'in_study', 'country' => 'RD Congo',
        ]);
        $this->building = Building::create([
            'project_id' => $this->project->id, 'code' => 'BAT-01', 'name' => 'Maison', 'usage_type' => 'residential', 'system_type' => 'hybrid',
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

    private function item(string $category, float $price, ?Organization $org = null): EquipmentItem
    {
        return EquipmentItem::create([
            'organization_id' => ($org ?? $this->org)->id, 'category' => $category, 'manufacturer' => 'Test', 'model' => 'M-'.uniqid(),
            'datasheet_reference' => 'DS', 'source_name' => 'Test', 'unit_label' => 'pièce', 'unit_price_usd' => $price,
            'is_active' => true, 'is_demo' => false, 'specs_json' => [],
        ]);
    }

    private function url(string $suffix = ''): string
    {
        return "/projects/{$this->project->id}/buildings/{$this->building->id}/rooms{$suffix}";
    }

    /** @return array<string, mixed> */
    private function payload(array $rest = []): array
    {
        return $rest + [
            'rooms' => [
                ['name' => 'Salon', 'type' => 'living', 'quantity' => 1, 'area_m2' => 20, 'distance_m' => 8, 'sockets' => 5, 'lights' => 2, 'switches' => 1, 'data_outlets' => 1],
                ['name' => 'Chambre', 'type' => 'bedroom', 'quantity' => 2, 'area_m2' => 12, 'distance_m' => 12, 'sockets' => 3, 'lights' => 1, 'switches' => 1, 'data_outlets' => 0],
            ],
            'loads' => [['name' => 'Clim', 'kind' => 'air_conditioner', 'quantity' => 1, 'power_w' => 1500, 'distance_m' => 10, 'three_phase' => false]],
            'socket_circuit' => '20', 'light_point_w' => 15, 'rcd_policy' => 'mixed', 'breaker_poles' => '1pn', 'wiring' => 'wires', 'surge_protection' => true, 'row_modules' => 13,
            'reserve_pct' => 20, 'socket_diversity_pct' => 20, 'load_diversity_pct' => 70, 'ambient_temp_c' => 35, 'grouped_circuits' => 1,
            'meters_per_point' => 4, 'cable_slack_pct' => 10,
        ];
    }

    public function test_study_is_saved_shown_and_versioned(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $this->actingAs($user)->get($this->url())->assertOk()->assertInertia(fn (Assert $p) => $p->component('RoomElectrical/Show')->where('run', null));
        $this->actingAs($user)->post($this->url('/run'), $this->payload())->assertSessionHasNoErrors()->assertRedirect($this->url());
        $this->actingAs($user)->post($this->url('/run'), $this->payload(['loads' => []]))->assertSessionHasNoErrors();
        $this->actingAs($user)->get($this->url())->assertInertia(fn (Assert $p) => $p
            ->where('run.version_number', 2)->where('run.outputs_json.socket_count', 11)->where('run.inputs_json.rooms.1.quantity', 2));
        $this->assertSame(1, CalculationRun::where('module_type', 'room_electrical')->where('is_current', true)->count());
        $this->actingAs($user)->post($this->url('/run'), $this->payload(['rooms' => [['name' => 'X', 'type' => 'castle']]]))
            ->assertSessionHasErrors(['rooms.0.type', 'rooms.0.area_m2']);
    }

    public function test_material_goes_to_the_quotation_and_the_report(): void
    {
        Storage::fake('local');
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        $socket = $this->item('accessory', 4);
        $this->actingAs($user)->post($this->url('/run'), $this->payload(['equipment_ids' => ['socket' => $socket->id, 'switch' => null]]))->assertSessionHasNoErrors();
        $this->actingAs($user)->post('/quotations', [
            'project_id' => $this->project->id, 'title' => 'Maison', 'display_currency' => 'USD', 'exchange_rate_usd_cdf' => 2800,
            'labor_cost_usd' => 0, 'transport_cost_usd' => 0, 'margin_pct' => 0, 'discount_pct' => 0, 'tax_pct' => 16, 'auto_populate_bom' => true,
        ])->assertSessionHasNoErrors();

        $bom = CalculationRun::where('module_type', 'room_electrical')->firstOrFail()->outputs_json['bom'];
        $quotation = Quotation::with('items')->firstOrFail();
        $this->assertCount(count($bom), $quotation->items);
        $line = $quotation->items->firstWhere('equipment_item_id', $socket->id);
        $this->assertEquals([11, 44], [$line->quantity, $line->line_total_usd]);
        $this->assertEquals(44, $quotation->subtotal_equipment_usd);
        $codes = array_column(app(QuotationConsistencyService::class)->check($quotation)['checks'], 'code');
        $this->assertContains('LOW_VOLTAGE_OK', $codes);

        $this->actingAs($user)->post('/reports/generate', ['project_id' => $this->project->id, 'report_type' => 'full_study', 'sections' => ['rooms', 'warnings']])->assertSessionHasNoErrors();
        Storage::disk('local')->assertExists(Report::firstOrFail()->file_path);
    }

    public function test_report_keeps_round_quantities_intact(): void
    {
        $user = $this->user(RolePermissions::ROLE_ENGINEER);
        // 10 m, sans chute : un appareil seul donne exactement 10 m de fil et de gaine.
        $rooms = [['name' => 'Local', 'type' => 'other', 'quantity' => 1, 'area_m2' => 10, 'distance_m' => 10, 'sockets' => 0, 'lights' => 0, 'switches' => 0, 'data_outlets' => 0]];
        $this->actingAs($user)->post($this->url('/run'), $this->payload(['rooms' => $rooms, 'cable_slack_pct' => 0]))->assertSessionHasNoErrors();

        $service = app(ReportService::class);
        $html = (new \ReflectionMethod($service, 'renderRoomSection'))->invoke($service, CalculationRun::where('module_type', 'room_electrical')->firstOrFail());
        $this->assertStringContainsString('<td>Gaine ou tube pour fils</td><td>10</td>', $html);
        $this->assertStringContainsString('<td>10 m</td>', $html);
        $this->assertStringContainsString('<td>2,5 mm²</td>', $html);
    }

    public function test_rights_and_organizations_are_respected(): void
    {
        $stranger = $this->user(RolePermissions::ROLE_ENGINEER, $this->organization());
        $this->actingAs($stranger)->get($this->url())->assertForbidden();
        $this->actingAs($stranger)->post($this->url('/run'), $this->payload())->assertForbidden();
        $this->actingAs($this->user(RolePermissions::ROLE_VIEWER))->post($this->url('/run'), $this->payload())->assertForbidden();

        foreach ([$this->item('accessory', 4, $this->organization()), $this->item('battery', 4)] as $item) {
            $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))->post($this->url('/run'), $this->payload(['equipment_ids' => ['socket' => $item->id]]))
                ->assertSessionHasErrors('equipment_ids.socket');
        }
        $this->assertSame(0, CalculationRun::count());
    }
}
