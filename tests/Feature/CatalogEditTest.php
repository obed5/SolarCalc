<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Models\User;
use Database\Seeders\AutoLubumbashiCatalogSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogEditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(AutoLubumbashiCatalogSeeder::class);
    }

    private function user(string $role): User
    {
        $org = Organization::create(['name' => 'Jawen '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @return array<string, mixed> */
    private function payload(EquipmentItem $item, array $override = []): array
    {
        return [
            'category' => $item->category,
            'manufacturer' => $item->manufacturer,
            'model' => $item->model,
            'sku' => $item->sku,
            'datasheet_reference' => $item->datasheet_reference,
            'datasheet_url' => $item->datasheet_url,
            'source_name' => $item->source_name,
            'unit_price_usd' => $item->unit_price_usd,
            'unit_label' => $item->unit_label,
            'specs_json' => $item->specs_json,
            ...$override,
        ];
    }

    public function test_admin_updates_price_of_an_imported_item_with_missing_datasheet_values(): void
    {
        $admin = $this->user(RolePermissions::ROLE_ADMIN);
        $longi = EquipmentItem::where('sku', 'AL-PNS021')->firstOrFail();
        // Fiche incomplète, comme un article importé dont le revendeur ne publie pas ces valeurs.
        $longi->update(['specs_json' => array_diff_key($longi->specs_json, array_flip(['voc_v', 'vmpp_v', 'isc_a', 'impp_a']))]);

        $this->actingAs($admin)->get('/catalog?search=PNS021')->assertOk()
            ->assertInertia(fn ($page) => $page->where('items.data.0.can_manage', true));

        // Voc / Vmpp / Isc / Impp absents de la fiche : le formulaire les envoie vides, ils restent absents.
        $specs = [...$longi->specs_json, 'voc_v' => '', 'vmpp_v' => '', 'isc_a' => '', 'impp_a' => ''];
        $this->actingAs($admin)
            ->put("/catalog/{$longi->id}", $this->payload($longi, ['unit_price_usd' => 175.5, 'specs_json' => $specs]))
            ->assertSessionHasNoErrors()
            ->assertRedirect('/catalog?search=PNS021');

        $longi->refresh();
        $this->assertEquals(175.5, (float) $longi->unit_price_usd);
        $this->assertArrayNotHasKey('voc_v', $longi->specs_json);
        $this->assertSame(585, $longi->specs_json['power_wp']);
        // Les caractéristiques sans règle propre sont conservées.
        $this->assertSame('15 ans produit / 25 ans performance', $longi->specs_json['warranty']);
        $this->assertSame(22.6, $longi->specs_json['efficiency_pct']);
    }

    public function test_numbers_sent_as_text_by_the_form_are_stored_as_numbers(): void
    {
        $admin = $this->user(RolePermissions::ROLE_ADMIN);
        $longi = EquipmentItem::where('sku', 'AL-PNS021')->firstOrFail();
        $specs = array_map(static fn ($v) => (string) $v, $longi->specs_json);

        $this->actingAs($admin)->put("/catalog/{$longi->id}", $this->payload($longi, ['specs_json' => $specs]))->assertSessionHasNoErrors();

        $saved = $longi->refresh()->specs_json;
        $this->assertSame(585, $saved['power_wp']);
        $this->assertSame(2.584, $saved['area_m2']);
        $this->assertSame('2279 × 1134 × 35', $saved['dimensions_mm']);
        $this->assertSame(count($specs), count($saved));
    }

    public function test_known_engine_values_cannot_be_erased_and_completed_values_are_kept(): void
    {
        $admin = $this->user(RolePermissions::ROLE_ADMIN);
        $longi = EquipmentItem::where('sku', 'AL-PNS021')->firstOrFail();

        $this->actingAs($admin)
            ->put("/catalog/{$longi->id}", $this->payload($longi, ['specs_json' => [...$longi->specs_json, 'power_wp' => '']]))
            ->assertSessionHasErrors('specs_json.power_wp');

        $this->actingAs($admin)
            ->put("/catalog/{$longi->id}", $this->payload($longi, ['specs_json' => [...$longi->specs_json, 'voc_v' => 53.2, 'vmpp_v' => 44.1, 'isc_a' => 13.9, 'impp_a' => 13.27]]))
            ->assertSessionHasNoErrors();
        $this->assertEquals(53.2, (float) $longi->refresh()->specs_json['voc_v']);
    }

    public function test_engineer_cannot_edit_the_shared_catalog(): void
    {
        $engineer = $this->user(RolePermissions::ROLE_ENGINEER);
        $item = EquipmentItem::where('sku', 'AL-CBE310')->firstOrFail();

        $this->actingAs($engineer)->get('/catalog?search=CBE310')->assertOk()
            ->assertInertia(fn ($page) => $page->where('items.data.0.can_manage', false));
        $this->actingAs($engineer)
            ->put("/catalog/{$item->id}", $this->payload($item, ['unit_price_usd' => 1]))
            ->assertForbidden();
    }

    public function test_item_without_any_spec_can_be_updated(): void
    {
        $admin = $this->user(RolePermissions::ROLE_ADMIN);
        $rail = EquipmentItem::where('sku', 'AL-ELC0440')->firstOrFail();
        $this->assertSame([], $rail->specs_json);

        $payload = $this->payload($rail, ['unit_price_usd' => 2.5]);
        unset($payload['specs_json']);
        $this->actingAs($admin)->put("/catalog/{$rail->id}", $payload)->assertSessionHasNoErrors();
        $this->assertEquals(2.5, (float) $rail->refresh()->unit_price_usd);
    }
}
