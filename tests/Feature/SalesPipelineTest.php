<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Buildings\Models\Building;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationConsistencyService;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\NormProfileSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Rentabilité (ROI) → cohérence devis/étude → facture, acomptes et encaissements.
 */
class SalesPipelineTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(NormProfileSeeder::class);
        $this->seed(DemoCatalogSeeder::class);
    }

    /** @return array{0: Organization, 1: User} */
    private function createOrgWithUser(string $role): array
    {
        $org = Organization::create([
            'name' => 'Bureau Ventes '.uniqid(),
            'country_code' => 'CD',
            'default_currency' => 'USD',
            'is_active' => true,
        ]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return [$org, $user];
    }

    /** @return array{0: Project, 1: Building, 2: Quotation} */
    private function studiedProjectWithQuotation(Organization $org, User $engineer): array
    {
        $client = Client::create(['organization_id' => $org->id, 'type' => 'company', 'name' => 'Hôtel Lubumbashi', 'country' => 'RD Congo', 'city' => 'Lubumbashi']);
        $project = Project::create([
            'organization_id' => $org->id,
            'client_id' => $client->id,
            'reference' => 'SC-VTE-'.uniqid(),
            'name' => 'Hybride hôtel',
            'status' => 'in_study',
            'country' => 'RD Congo',
            'city' => 'Lubumbashi',
            'site_hsp_annual' => 5.2,
            'site_temp_min_c' => 10.0,
            'site_temp_max_c' => 36.0,
            'solar_data_source' => 'PVGIS 5.2 SARAH2',
        ]);
        $building = Building::create([
            'project_id' => $project->id,
            'code' => 'BAT-01',
            'name' => 'Bâtiment principal',
            'usage_type' => 'commercial',
            'system_type' => 'hybrid',
            'phase_type' => 'three_phase',
            'nominal_voltage_v' => 400,
            'frequency_hz' => 50,
            'earthing_system' => 'TT',
            'roof_area_m2' => 160,
        ]);
        $base = "/projects/{$project->id}/buildings/{$building->id}";

        $this->actingAs($engineer)->post("{$base}/energy/appliances", [
            'name' => 'Équipements cuisine',
            'category' => 'medical',
            'load_type' => 'AC',
            'rated_power_w' => 1000,
            'power_factor' => 0.9,
            'startup_factor' => 1.5,
            'quantity' => 2,
            'daily_hours' => 10,
            'utilization_factor' => 0.8,
            'simultaneity_factor' => 0.9,
            'priority' => 'critical',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->actingAs($engineer)->post("{$base}/energy/run")->assertRedirect();

        $panel = EquipmentItem::where('category', 'pv_panel')->firstOrFail();
        $battery = EquipmentItem::where('category', 'battery')->firstOrFail();
        $inverter = EquipmentItem::where('category', 'inverter')->where('specs_json->phase_type', 'three_phase')->firstOrFail();

        $this->actingAs($engineer)->post("{$base}/solar/pv", ['panel_id' => $panel->id])->assertRedirect();
        $this->actingAs($engineer)->post("{$base}/solar/battery", [
            'battery_id' => $battery->id, 'autonomy_days' => 1.0, 'bus_voltage_v' => 48, 'dod_pct' => 85, 'round_trip_efficiency_pct' => 95,
        ])->assertRedirect();
        $this->actingAs($engineer)->post("{$base}/solar/compatibility", [
            'panel_id' => $panel->id, 'inverter_id' => $inverter->id, 'panels_per_string' => 10, 'strings_per_mppt' => 1, 'used_mppt_count' => 2,
        ])->assertRedirect();

        $this->actingAs($engineer)->post('/quotations', [
            'project_id' => $project->id,
            'title' => 'Devis hybride',
            'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2800,
            'labor_cost_usd' => 1000,
            'transport_cost_usd' => 250,
            'margin_pct' => 10,
            'discount_pct' => 0,
            'tax_pct' => 16,
            'auto_populate_bom' => true,
        ])->assertRedirect();

        return [$project, $building, Quotation::where('project_id', $project->id)->firstOrFail()];
    }

    private function headerPayload(Quotation $q, string $status): array
    {
        return [
            'title' => $q->title,
            'status' => $status,
            'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => $q->exchange_rate_usd_cdf,
            'labor_cost_usd' => $q->labor_cost_usd,
            'transport_cost_usd' => $q->transport_cost_usd,
            'margin_pct' => $q->margin_pct,
            'discount_pct' => $q->discount_pct,
            'tax_pct' => $q->tax_pct,
        ];
    }

    public function test_financial_analysis_uses_the_quotation_as_investment_and_is_persisted(): void
    {
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [$project, $building, $quotation] = $this->studiedProjectWithQuotation($org, $engineer);
        $base = "/projects/{$project->id}/buildings/{$building->id}";

        $this->actingAs($engineer)->get("{$base}/solar")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Solar/Show')
                ->where('financialDefaults.investment_cost_usd', fn ($v) => abs((float) $v - $quotation->total_ttc_usd) < 0.01)
                ->where('financialDefaults.quotation_reference', $quotation->reference));

        $this->actingAs($engineer)->post("{$base}/solar/financial", [
            'price_currency' => 'CDF',
            'grid_tariff_per_kwh' => 560,          // 0,20 USD/kWh au taux 2800
            'grid_availability_hours_per_day' => 12,
            'has_generator' => true,
            'fuel_price_per_liter' => 4200,         // 1,50 USD/L
            'generator_kwh_per_liter' => 3,
            'annual_maintenance_cost_usd' => 100,
            'analysis_years' => 20,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $run = CalculationRun::where('building_id', $building->id)->where('module_type', 'financial_analysis')->firstOrFail();
        $this->assertEqualsWithDelta($quotation->total_ttc_usd, $run->inputs_json['investment_cost'], 0.01);
        $this->assertEqualsWithDelta(0.2, $run->inputs_json['grid_tariff_per_kwh'], 1e-6);
        $this->assertEqualsWithDelta(1.5, $run->inputs_json['fuel_price_per_liter'], 1e-6);
        $this->assertCount(20, $run->outputs_json['cashflows']);
        $this->assertGreaterThan(0, $run->outputs_json['baseline_annual_cost']);
        $this->assertSame($quotation->id, $run->parent_run_ids_json['quotation_id']);

        // Résumé de rentabilité visible sur le devis
        $this->actingAs($engineer)->get("/quotations/{$quotation->id}")
            ->assertInertia(fn (Assert $page) => $page->has('financialRuns', 1));

        // Groupe électrogène sans prix du carburant → refusé
        $this->actingAs($engineer)->post("{$base}/solar/financial", ['has_generator' => true])
            ->assertSessionHasErrors('fuel_price_per_liter');
    }

    public function test_quotation_consistency_detects_missing_and_undersized_equipment(): void
    {
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [, , $quotation] = $this->studiedProjectWithQuotation($org, $engineer);
        $service = app(QuotationConsistencyService::class);

        $report = $service->check($quotation->fresh());
        $codes = array_column($report['checks'], 'code');
        $this->assertContains('PV_OK', $codes);
        $this->assertContains('BATTERY_OK', $codes);
        $this->assertNotContains('PV_MISSING', $codes);

        // Le commercial réduit les panneaux à 1 unité → sous-dimensionné
        $pvItem = $quotation->items()->whereHas('equipmentItem', fn ($q) => $q->where('category', 'pv_panel'))->firstOrFail();
        $pvItem->update(['quantity' => 1]);
        $codes = array_column($service->check($quotation->fresh())['checks'], 'code');
        $this->assertContains('PV_UNDERSIZED', $codes);

        // Batteries supprimées → erreur bloquante
        $quotation->items()->whereHas('equipmentItem', fn ($q) => $q->where('category', 'battery'))->delete();
        $report = $service->check($quotation->fresh());
        $this->assertSame('error', $report['status']);
        $this->assertContains('BATTERY_MISSING', array_column($report['checks'], 'code'));

        // Passer le devis à « envoyé » avec des erreurs → avertissement explicite
        $this->actingAs($engineer)->put("/quotations/{$quotation->id}", $this->headerPayload($quotation->fresh(), 'sent'))
            ->assertRedirect()
            ->assertSessionHas('warning');

        $this->actingAs($engineer)->get("/quotations/{$quotation->id}")
            ->assertInertia(fn (Assert $page) => $page->where('consistency.status', 'error'));
    }

    public function test_invoice_deposits_and_payments_lifecycle(): void
    {
        [$org, $engineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        [$otherOrg, $otherEngineer] = $this->createOrgWithUser(RolePermissions::ROLE_ENGINEER);
        $viewer = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $viewer->assignRole(RolePermissions::ROLE_VIEWER);
        [, , $quotation] = $this->studiedProjectWithQuotation($org, $engineer);

        // Devis en brouillon : conversion refusée
        $this->actingAs($engineer)->post("/quotations/{$quotation->id}/invoice", ['deposit_requested_pct' => 50])
            ->assertSessionHasErrors('quotation');
        $this->assertSame(0, Invoice::count());

        $this->actingAs($engineer)->put("/quotations/{$quotation->id}", $this->headerPayload($quotation, 'approved'))->assertRedirect();
        $quotation->refresh();

        $this->actingAs($engineer)->post("/quotations/{$quotation->id}/invoice", [
            'deposit_requested_pct' => 50,
            'issue_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
        ])->assertRedirect();

        $invoice = Invoice::where('quotation_id', $quotation->id)->firstOrFail();
        $this->assertMatchesRegularExpression('/^FAC-\d{4}-\d{4}$/', $invoice->reference);
        $this->assertSame('issued', $invoice->status);
        $this->assertEqualsWithDelta($quotation->total_ttc_usd, $invoice->total_ttc_usd, 0.001);
        $this->assertEqualsWithDelta($quotation->total_ht_usd, (float) $invoice->items()->sum('line_total_usd'), 0.001);
        $this->assertEqualsWithDelta($invoice->total_ttc_usd / 2, $invoice->depositRequestedUsd(), 0.01);

        // Une seule facture active par devis
        $this->actingAs($engineer)->post("/quotations/{$quotation->id}/invoice", [])->assertSessionHasErrors('quotation');

        // Acompte payé en CDF par Mobile Money, converti au taux figé du devis
        $depositCdf = round($invoice->depositRequestedUsd() * 2800, 2);
        $this->actingAs($engineer)->post("/invoices/{$invoice->id}/payments", [
            'paid_at' => now()->toDateString(),
            'currency' => 'CDF',
            'amount' => $depositCdf,
            'method' => 'mobile_money',
            'provider' => 'M-Pesa',
            'transaction_reference' => 'MP-TEST-001',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $invoice->refresh();
        $this->assertSame('partially_paid', $invoice->status);
        $this->assertEqualsWithDelta($invoice->depositRequestedUsd(), $invoice->amount_paid_usd, 0.01);
        $this->assertTrue($invoice->payments()->first()->is_deposit);

        // Paiement supérieur au solde : refusé
        $this->actingAs($engineer)->post("/invoices/{$invoice->id}/payments", [
            'paid_at' => now()->toDateString(), 'currency' => 'USD', 'amount' => $invoice->balance_usd + 50, 'method' => 'cash',
        ])->assertSessionHasErrors('amount');

        // Un lecteur ne peut pas encaisser, une autre organisation ne voit rien
        $this->actingAs($viewer)->post("/invoices/{$invoice->id}/payments", [
            'paid_at' => now()->toDateString(), 'currency' => 'USD', 'amount' => 10, 'method' => 'cash',
        ])->assertForbidden();
        $this->actingAs($otherEngineer)->get("/invoices/{$invoice->id}")->assertForbidden();
        $this->actingAs($otherEngineer)->get("/invoices/{$invoice->id}/export/pdf")->assertForbidden();
        $this->actingAs($otherEngineer)->get('/invoices')
            ->assertInertia(fn (Assert $page) => $page->has('invoices.data', 0));

        // Solde réglé en espèces → facture soldée
        $this->actingAs($engineer)->post("/invoices/{$invoice->id}/payments", [
            'paid_at' => now()->toDateString(), 'currency' => 'USD', 'amount' => $invoice->balance_usd, 'method' => 'cash',
        ])->assertSessionHasNoErrors();
        $invoice->refresh();
        $this->assertSame('paid', $invoice->status);
        $this->assertEqualsWithDelta(0.0, $invoice->balance_usd, 0.001);

        // Annulation impossible tant que des encaissements existent
        $this->actingAs($engineer)->post("/invoices/{$invoice->id}/cancel", ['reason' => 'Erreur de saisie'])
            ->assertSessionHasErrors('reason');

        // Suppression d'un encaissement → statut recalculé
        $last = $invoice->payments()->latest('id')->first();
        $this->actingAs($engineer)->delete("/invoices/{$invoice->id}/payments/{$last->id}")->assertRedirect();
        $this->assertSame('partially_paid', $invoice->fresh()->status);

        // PDF facture et devis
        $pdf = $this->actingAs($engineer)->get("/invoices/{$invoice->id}/export/pdf");
        $pdf->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', $pdf->getContent());
        $qpdf = $this->actingAs($engineer)->get("/quotations/{$quotation->id}/export/pdf");
        $qpdf->assertOk();
        $this->assertStringStartsWith('%PDF-', $qpdf->getContent());
        // Voir / imprimer : affiché dans le navigateur ; Télécharger : enregistré comme fichier.
        $this->assertStringStartsWith('inline;', (string) $qpdf->headers->get('Content-Disposition'));
        $this->assertStringStartsWith('inline;', (string) $this->actingAs($engineer)->get("/quotations/{$quotation->id}/export/pdf?mode=inline")->headers->get('Content-Disposition'));
        $this->assertStringStartsWith('attachment;', (string) $this->actingAs($engineer)->get("/invoices/{$invoice->id}/export/pdf?mode=download")->headers->get('Content-Disposition'));

        // Tableau de bord des factures
        $this->actingAs($engineer)->get('/invoices')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Invoices/Index')
                ->has('invoices.data', 1)
                ->where('totals.outstanding_usd', fn ($v) => (float) $v > 0));

        $this->assertNotNull($otherOrg);
    }
}
