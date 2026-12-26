<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\ActivityLog;
use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Services\EquipmentWorkbook;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Writer;
use Tests\TestCase;

class EquipmentSpreadsheetTest extends TestCase
{
    use RefreshDatabase;

    private const PANEL = ['power_wp' => 550, 'voc_v' => 49.8, 'vmpp_v' => 41.9, 'isc_a' => 13.9, 'impp_a' => 13.1, 'cells' => '144 (6x24)'];

    private const HEAD = ['N°', 'Fabricant', 'Modèle', 'Prix unitaire (USD)', 'Tension circuit ouvert Voc (V)'];

    private Organization $org;

    /** @var array<int, string> */
    private array $files = [];

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->seed(RolePermissionSeeder::class);
        // Première organisation = propriétaire du catalogue commun ; les tests utilisent la seconde.
        $this->organization();
        $this->org = $this->organization();
    }

    protected function tearDown(): void
    {
        array_map(unlink(...), array_filter($this->files, is_file(...)));
        parent::tearDown();
    }

    private function organization(): Organization
    {
        return Organization::create(['name' => 'Bureau '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
    }

    private function user(string $role = RolePermissions::ROLE_ENGINEER): User
    {
        $user = User::factory()->create(['organization_id' => $this->org->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $with */
    private function item(array $with = []): EquipmentItem
    {
        return EquipmentItem::create($with + [
            'organization_id' => $this->org->id, 'category' => 'pv_panel', 'manufacturer' => 'Test', 'model' => 'P-'.uniqid(),
            'datasheet_reference' => '=1+1', 'source_name' => 'Test', 'unit_label' => 'pièce', 'unit_price_usd' => 100,
            'is_active' => true, 'is_demo' => false, 'specs_json' => self::PANEL,
        ]);
    }

    private function path(): string
    {
        return $this->files[] = storage_path('framework/cache/test-'.uniqid().'.xlsx');
    }

    /** @param array<string, array<int, array<int, mixed>>> $sheets */
    private function workbook(array $sheets): UploadedFile
    {
        $path = $this->path();
        $writer = new Writer;
        $writer->openToFile($path);
        foreach (array_keys($sheets) as $i => $name) {
            $sheet = $i === 0 ? $writer->getCurrentSheet() : $writer->addNewSheetAndMakeItCurrent();
            $sheet->setName($name);
            foreach ($sheets[$name] as $row) {
                $writer->addRow(Row::fromValues($row));
            }
        }
        $writer->close();

        return new UploadedFile($path, 'prix.xlsx', null, null, true);
    }

    /** @return array<string, mixed> */
    private function preview(UploadedFile $file): array
    {
        $this->post('/catalog/import', ['file' => $file])->assertSessionHasNoErrors()->assertRedirect('/catalog/import');

        return $this->get('/catalog/import')->assertOk()->viewData('page')['props']['analysis'];
    }

    public function test_exported_file_reimported_untouched_changes_nothing(): void
    {
        $this->item();
        $this->item(['category' => 'cable', 'description' => "Deux\r\nlignes", 'unit_price_usd' => null, 'specs_json' => ['section_mm2' => 2.5, 'material' => 'Cu']]);
        $this->item(['category' => 'inverter', 'is_active' => false, 'specs_json' => ['phase_type' => 'single_phase', 'rated_power_w' => 5000]]);
        $other = $this->item(['organization_id' => $this->organization()->id, 'model' => 'SECRET-AUTRE']);

        $this->actingAs($this->user());
        $response = $this->get('/catalog/export')->assertOk();
        $path = $this->path();
        copy($response->baseResponse->getFile()->getPathname(), $path);
        $this->files[] = $response->baseResponse->getFile()->getPathname();

        $ids = array_column(array_column(app(EquipmentWorkbook::class)->read($path)['rows'], 'values'), 'id');
        $this->assertCount(3, $ids);
        $this->assertNotContains($other->id, $ids);

        $analysis = $this->preview(new UploadedFile($path, 'c.xlsx', null, null, true));
        $this->assertSame(['update' => 0, 'create' => 0, 'error' => 0, 'unchanged' => 3], $analysis['counts']);
        $this->assertSame([], $analysis['notices']);
    }

    public function test_a_new_item_keeps_the_category_of_its_sheet(): void
    {
        $this->actingAs($this->user());
        $analysis = $this->preview($this->workbook(['Caméras' => [
            ['N°', 'Fabricant', 'Modèle', 'Référence fiche technique', 'Source des données', 'Puissance consommée max (W)'],
            ['', 'Test', 'CAM-1', 'DS-1', 'Fiche fabricant', 6],
        ]]));
        $this->assertSame(['update' => 0, 'create' => 1, 'error' => 0, 'unchanged' => 0], $analysis['counts']);
        $this->post('/catalog/import/apply', ['fingerprint' => $analysis['fingerprint']])->assertRedirect('/catalog')->assertSessionHas('success');

        $item = EquipmentItem::where('model', 'CAM-1')->firstOrFail();
        $this->assertSame('camera', $item->category);
        $this->assertEquals(6, $item->specs_json['consumption_w']);
    }

    public function test_preview_saves_nothing_then_apply_updates_and_creates(): void
    {
        $item = $this->item();
        $this->actingAs($this->user());

        $analysis = $this->preview($this->workbook(['Panneaux PV' => [
            [...self::HEAD, 'Référence fiche technique', 'Source des données', 'Puissance crête STC (Wc)', 'Tension MPP Vmpp (V)', 'Courant court-circuit Isc (A)', 'Courant MPP Impp (A)', 'Ma note'],
            [$item->id, 'Test', $item->model, '1 250,50 $', '', '', '', '', '', '', '', 'x'],
            [],
            ['', 'Neuf', 'N-600', 180, 52.1, 'DS-600', 'Fiche fabricant', 600, 43.5, 14.5, 13.8],
        ]]));

        $this->assertSame(['update' => 1, 'create' => 1, 'error' => 0, 'unchanged' => 0], $analysis['counts']);
        $this->assertEquals([['key' => 'unit_price_usd', 'label' => 'Prix unitaire (USD)', 'from' => 100, 'to' => 1250.5]], $analysis['rows'][0]['changes']);
        $this->assertCount(1, $analysis['rows'][0]['warnings']);
        $this->assertSame(4, $analysis['rows'][1]['line']);
        $this->assertStringContainsString('Ma note', $analysis['notices'][0]);
        $this->assertSame(100.0, $item->refresh()->unit_price_usd);
        $this->assertSame(1, EquipmentItem::count());

        $this->post('/catalog/import/apply', ['fingerprint' => $analysis['fingerprint']])->assertRedirect('/catalog')->assertSessionHas('success');
        $item->refresh();
        $this->assertSame(1250.5, $item->unit_price_usd);
        $this->assertEquals(self::PANEL, $item->specs_json);
        $created = EquipmentItem::where('model', 'N-600')->sole();
        $this->assertSame($this->org->id, $created->organization_id);
        $this->assertSame('pièce', $created->unit_label);
        $this->assertEquals(600, $created->specs_json['power_wp']);
        $this->assertSame([], Storage::disk('local')->allFiles('catalog-imports'));
        $this->assertStringContainsString('1 article(s) modifié(s), 1 ajouté(s)', ActivityLog::where('action', 'equipment.imported')->sole()->description);
    }

    public function test_wrong_rows_are_explained_and_left_out(): void
    {
        $good = $this->item();
        $twin = $this->item();
        $shared = $this->item(['organization_id' => null]);
        $foreign = $this->item(['organization_id' => $this->organization()->id]);
        $this->actingAs($this->user());

        $analysis = $this->preview($this->workbook(['Panneaux PV' => [
            self::HEAD,
            [$good->id, 'Test', $good->model, 120, 50],
            [$good->id, 'Test', $good->model, 130, 50],
            [$twin->id, 'Test', $twin->model, 'à voir', 50],
            [$shared->id, 'Test', $shared->model, 1, ''],
            [$foreign->id, 'Test', $foreign->model, 1, ''],
            ['', 'Test', $twin->model, 1, 50],
            ['', 'Sans', 'Fiche', 1, 50],
        ], 'Batteries' => [['N°', 'Prix unitaire (USD)'], [$twin->id, 5]]]));

        $this->assertSame(['update' => 1, 'create' => 0, 'error' => 7, 'unchanged' => 0], $analysis['counts']);
        $errors = array_map(fn (array $r): string => implode(' ', $r['errors']), $analysis['rows']);
        $this->assertStringContainsString('déjà à la ligne 2', $errors[1]);
        $this->assertStringContainsString('« à voir » n’est pas un nombre', $errors[2]);
        $this->assertStringContainsString('catalogue commun', $errors[3]);
        $this->assertStringContainsString('introuvable', $errors[4]);
        $this->assertStringContainsString('fiche technique', $errors[6]);
        $this->assertStringContainsString('Panneaux PV', $errors[7]);

        $this->post('/catalog/import/apply', ['fingerprint' => $analysis['fingerprint']])->assertSessionHas('success');
        $this->assertSame(120.0, $good->refresh()->unit_price_usd);
        $this->assertEquals(50, $good->specs_json['voc_v']);
        foreach ([$twin, $shared, $foreign] as $untouched) {
            $this->assertSame(100.0, $untouched->refresh()->unit_price_usd);
        }
        $this->assertSame(4, EquipmentItem::count());
    }

    public function test_existing_article_is_not_created_twice(): void
    {
        $item = $this->item();
        $this->actingAs($this->user());
        $head = [...self::HEAD, 'Référence fiche technique', 'Source des données', 'Puissance crête STC (Wc)', 'Tension MPP Vmpp (V)', 'Courant court-circuit Isc (A)', 'Courant MPP Impp (A)'];
        $row = ['', 'TEST', $item->model, 180, 52.1, 'DS', 'Fiche', 600, 43.5, 14.5, 13.8];

        $analysis = $this->preview($this->workbook(['Panneaux PV' => [$head, $row]]));
        $this->assertStringContainsString('existe déjà', $analysis['rows'][0]['errors'][0]);
    }

    public function test_catalog_changed_after_preview_asks_for_a_new_check(): void
    {
        $item = $this->item();
        $this->actingAs($this->user());
        $analysis = $this->preview($this->workbook(['Panneaux PV' => [self::HEAD, [$item->id, 'Test', $item->model, 120, '']]]));

        $item->update(['unit_price_usd' => 110]);
        $this->post('/catalog/import/apply', ['fingerprint' => $analysis['fingerprint']])->assertRedirect('/catalog/import')->assertSessionHas('warning');
        $this->assertSame(110.0, $item->refresh()->unit_price_usd);
    }

    public function test_bad_files_and_readers_are_refused(): void
    {
        $this->actingAs($this->user());
        $this->post('/catalog/import', ['file' => UploadedFile::fake()->create('prix.csv', 1)])->assertSessionHasErrors('file');
        $this->post('/catalog/import', ['file' => UploadedFile::fake()->createWithContent('faux.xlsx', 'pas un classeur')])->assertSessionHasErrors('file');
        $this->post('/catalog/import', ['file' => $this->workbook(['Feuil1' => [['a']]])])->assertSessionHasErrors('file');
        $this->post('/catalog/import', ['file' => $this->workbook(['Batteries' => [['Prix'], [1]]])])->assertSessionHasErrors('file');
        $this->get('/catalog/import')->assertInertia(fn (Assert $page) => $page->component('Catalog/Import')->where('analysis', null));

        $this->actingAs($this->user(RolePermissions::ROLE_VIEWER));
        $this->get('/catalog/import')->assertForbidden();
        $this->post('/catalog/import/apply', ['fingerprint' => str_repeat('a', 64)])->assertForbidden();
    }

    public function test_column_titles_are_unique(): void
    {
        $titles = array_map(mb_strtolower(...), [...array_values(EquipmentWorkbook::COLUMNS), ...array_values(EquipmentWorkbook::specLabels())]);
        $this->assertSame($titles, array_values(array_unique($titles)));
    }
}
