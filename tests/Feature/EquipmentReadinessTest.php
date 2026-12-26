<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Services\EquipmentReadiness;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class EquipmentReadinessTest extends TestCase
{
    use RefreshDatabase;

    private const PANEL = ['power_wp' => 550, 'voc_v' => 49.8, 'vmpp_v' => 41.9, 'isc_a' => 13.9, 'impp_a' => 13.1];

    private const PANEL_EXTRA = ['temp_coeff_voc_pct' => -0.28, 'temp_coeff_vmpp_pct' => -0.34, 'noct_c' => 45, 'area_m2' => 2.58, 'weight_kg' => 28, 'max_series_fuse_a' => 25];

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->org = $this->organization();
    }

    private function organization(): Organization
    {
        return Organization::create(['name' => 'Bureau '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
    }

    private function user(string $role): User
    {
        $user = User::factory()->create(['organization_id' => $this->org->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $specs */
    private function item(string $category, array $specs, string $model = 'M', ?float $price = 10, ?Organization $org = null): EquipmentItem
    {
        return EquipmentItem::create([
            'organization_id' => ($org ?? $this->org)->id, 'category' => $category, 'manufacturer' => 'Test', 'model' => $model,
            'datasheet_reference' => 'DS', 'source_name' => 'Test', 'unit_label' => 'pièce', 'unit_price_usd' => $price,
            'is_active' => true, 'is_demo' => false, 'specs_json' => $specs,
        ]);
    }

    public function test_status_follows_the_data_needed_by_the_engines(): void
    {
        $assess = fn (string $category, array $specs): ?array => app(EquipmentReadiness::class)
            ->assess(new EquipmentItem(['category' => $category, 'specs_json' => $specs]));

        $this->assertSame('ready', $assess('pv_panel', self::PANEL + self::PANEL_EXTRA)['status']);
        $this->assertSame('partial', $assess('pv_panel', self::PANEL)['status']);

        $blocked = $assess('pv_panel', ['voc_v' => 0, 'isc_a' => ''] + self::PANEL);
        $this->assertSame('blocked', $blocked['status']);
        $this->assertSame(['voc_v', 'isc_a'], $blocked['missing_required']);

        // Onduleur réseau : crête et données batterie sans objet
        $grid = ['rated_power_w' => 35000, 'phase_type' => 'three_phase', 'inverter_type' => 'on_grid', 'max_dc_voltage_v' => 1100, 'mppt_min_v' => 200, 'mppt_max_v' => 1000, 'mppt_trackers' => 2, 'max_pv_power_w' => 45500, 'mppt_max_current_a' => 40, 'mppt_max_isc_a' => 60];
        $this->assertSame('ready', $assess('inverter', $grid)['status']);
        $this->assertSame(
            ['surge_power_w', 'battery_voltage_v', 'max_charge_current_a', 'max_discharge_current_a'],
            $assess('inverter', ['inverter_type' => 'hybrid'] + $grid)['missing_advised']
        );

        $converter = ['rated_power_w' => 1000, 'phase_type' => 'single_phase', 'inverter_type' => 'off_grid', 'battery_voltage_v' => 12];
        $this->assertSame('no_pv_input', $assess('inverter', $converter)['status']);
        // Entrée solaire partiellement renseignée, ou hybride : c'est bien une fiche incomplète
        $this->assertSame('blocked', $assess('inverter', $converter + ['mppt_max_v' => 145])['status']);
        $this->assertSame('blocked', $assess('inverter', ['inverter_type' => 'hybrid'] + $converter)['status']);

        $this->assertNull($assess('cable', []));
    }

    public function test_catalog_counts_and_filters_sheets(): void
    {
        $this->item('pv_panel', self::PANEL + self::PANEL_EXTRA, 'COMPLET');
        $this->item('pv_panel', ['power_wp' => 400], 'BLOQUE');
        $this->item('cable', [], 'SANS-PRIX', null);
        $this->item('pv_panel', ['power_wp' => 400], 'AUTRE-ORG', 10, $this->organization());

        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))->get('/catalog?sheet=blocked')->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('sheets', ['blocked' => 1, 'partial' => 0, 'ready' => 1, 'no_pv_input' => 0, 'no_price' => 1])
                ->has('items.data', 1)
                ->where('items.data.0.model', 'BLOQUE')
                ->where('items.data.0.readiness.missing_required', ['voc_v', 'vmpp_v', 'isc_a', 'impp_a']));

        $this->get('/catalog?sheet=no_price')->assertInertia(fn (Assert $page) => $page
            ->has('items.data', 1)->where('items.data.0.model', 'SANS-PRIX')->where('items.data.0.readiness', null));
        $this->get('/catalog?sheet=no_pv_input')->assertInertia(fn (Assert $page) => $page->has('items.data', 0));
        $this->get('/catalog?sheet=nimporte')->assertInertia(fn (Assert $page) => $page
            ->where('filters.sheet', '')->has('items.data', 3));
    }

    public function test_dashboard_reminds_only_users_who_can_complete_sheets(): void
    {
        $this->item('pv_panel', ['power_wp' => 400]);

        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))->get('/dashboard')
            ->assertInertia(fn (Assert $page) => $page
                ->where('todo.items.0.label', 'Fiches à compléter')
                ->where('todo.items.0.href', '/catalog?sheet=blocked'));
        $this->actingAs($this->user(RolePermissions::ROLE_VIEWER))->get('/dashboard')
            ->assertInertia(fn (Assert $page) => $page->where('todo.total', 0));
    }
}
