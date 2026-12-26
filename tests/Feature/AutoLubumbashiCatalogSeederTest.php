<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use Database\Seeders\AutoLubumbashiCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AutoLubumbashiCatalogSeederTest extends TestCase
{
    use RefreshDatabase;

    private function expectedCount(): int
    {
        return count(json_decode((string) file_get_contents(AutoLubumbashiCatalogSeeder::DATA_FILE), true)['items']);
    }

    public function test_seeds_global_non_demo_items_with_source_and_link(): void
    {
        $this->seed(AutoLubumbashiCatalogSeeder::class);

        $items = EquipmentItem::where('sku', 'like', 'AL-%')->get();
        $this->assertCount($this->expectedCount(), $items);
        $this->assertTrue($items->every(fn (EquipmentItem $i) => $i->organization_id === null && ! $i->is_demo && $i->is_active && $i->verified_at === null));
        $this->assertTrue($items->every(fn (EquipmentItem $i) => str_starts_with((string) $i->datasheet_url, 'https://autolubumbashi.com/product/')));

        $deye = EquipmentItem::where('sku', 'AL-INV050')->firstOrFail();
        $this->assertSame('inverter', $deye->category);
        $this->assertSame(35000, $deye->specs_json['rated_power_w']);
        $this->assertSame(2, $deye->specs_json['mppt_trackers']);

        // Valeurs complétées depuis les fiches constructeur, avec leur source dans la description.
        $longi = EquipmentItem::where('sku', 'AL-PNS021')->firstOrFail();
        $this->assertSame(585, $longi->specs_json['power_wp']);
        $this->assertSame(52.36, $longi->specs_json['voc_v']);
        $this->assertStringContainsString('fiche constructeur LONGi', $longi->description);

        // Aucune valeur inventée : l'Isc max par MPPT n'est pas publié, il reste absent.
        $inverter = EquipmentItem::where('sku', 'AL-INV007F')->firstOrFail();
        $this->assertSame(20, $inverter->specs_json['mppt_max_current_a']);
        $this->assertArrayNotHasKey('mppt_max_isc_a', $inverter->specs_json);

        // Câbles vendus au rouleau : l'unité le dit.
        $this->assertSame('rouleau 100 m', EquipmentItem::where('sku', 'AL-CBE310')->value('unit_label'));
    }

    public function test_rerun_is_idempotent_and_never_overwrites_admin_changes(): void
    {
        $this->seed(AutoLubumbashiCatalogSeeder::class);

        $longi = EquipmentItem::where('sku', 'AL-PNS021')->firstOrFail();
        $longi->update([
            'unit_price_usd' => 199.00,
            'is_active' => false,
            'specs_json' => [...$longi->specs_json, 'power_wp' => 590, 'voc_v' => 53.0],
        ]);
        $cable = EquipmentItem::where('sku', 'AL-CBE310')->firstOrFail();
        $cable->update(['specs_json' => []]);

        $this->seed(AutoLubumbashiCatalogSeeder::class);

        $this->assertSame($this->expectedCount(), EquipmentItem::where('sku', 'like', 'AL-%')->count());
        $longi->refresh();
        $this->assertEquals(199.00, (float) $longi->unit_price_usd);
        $this->assertFalse($longi->is_active);
        $this->assertSame(590, $longi->specs_json['power_wp']);
        $this->assertSame(53.0, (float) $longi->specs_json['voc_v']);
        // Les caractéristiques effacées sont complétées de nouveau.
        $this->assertSame(2.5, (float) $cable->refresh()->specs_json['section_mm2']);
    }
}
