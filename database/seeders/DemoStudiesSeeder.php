<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Invoicing\Services\InvoiceService;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\SolarSizing\Services\QuickSizingService;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Études de démonstration complètes (bilan, champ PV, batteries, compatibilité, rentabilité, devis).
 *
 * Toutes les valeurs calculées sortent des moteurs réels via QuickSizingService : le seeder ne fournit
 * que des ENTRÉES de démonstration (sites, appareils, HSP « Valeur de démonstration »), jamais de résultats.
 * Idempotent : un scénario dont le projet existe déjà (même nom, même organisation) n'est pas recréé.
 * Nécessite DemoOrganizationSeeder et DemoCatalogSeeder.
 */
class DemoStudiesSeeder extends Seeder
{
    private const SOURCE = 'Valeur de démonstration — remplacer par PVGIS / NASA POWER pour une étude réelle';

    public function run(): void
    {
        $engineer = User::role(RolePermissions::ROLE_ENGINEER)
            ->where('email', 'ingenieur@solarcalc.local')
            ->first();

        if (! $engineer || ! $engineer->organization_id) {
            $this->command?->warn('DemoStudiesSeeder : compte ingénieur de démonstration introuvable, exécutez DemoOrganizationSeeder d\'abord.');

            return;
        }

        $orgId = (int) $engineer->organization_id;
        $service = app(QuickSizingService::class);

        foreach ($this->scenarios() as $scenario) {
            $quotation = $this->ensureStudy($service, $scenario, $engineer, $orgId);
            if ($quotation === null) {
                continue;
            }

            if ($scenario['quotation_status'] !== 'draft' && $quotation->status === 'draft') {
                $quotation->update(['status' => $scenario['quotation_status']]);
            }

            if (! empty($scenario['invoice'])) {
                $this->ensureInvoice($quotation->fresh(), $scenario['invoice'], $engineer);
            }
        }
    }

    /** @param array<string, mixed> $scenario */
    private function ensureStudy(QuickSizingService $service, array $scenario, User $engineer, int $orgId): ?Quotation
    {
        $existing = Project::where('organization_id', $orgId)->where('name', $scenario['data']['project_name'])->first();
        if ($existing) {
            $this->command?->line("  · {$existing->reference} déjà présent — {$existing->name}");

            return Quotation::where('project_id', $existing->id)->orderBy('id')->first();
        }

        $panel = EquipmentItem::visibleToOrganization($orgId)
            ->where('category', 'pv_panel')
            ->where('model', 'like', $scenario['panel_model'].'%')
            ->first();
        if (! $panel) {
            $this->command?->warn("  ! Panneau {$scenario['panel_model']} absent du catalogue : scénario ignoré.");

            return null;
        }

        $data = $scenario['data'] + ['panel_id' => $panel->id];

        try {
            $validated = Validator::make($data, QuickSizingService::rules($orgId))->validate();
            $quotation = $service->store($validated, $engineer);
        } catch (ValidationException $e) {
            $this->command?->warn('  ! '.$scenario['data']['project_name'].' : '.collect($e->errors())->flatten()->implode(' '));

            return null;
        }

        $quotation->load('project.client');
        $quotation->project->update(['is_demo' => true]);
        $quotation->project->client?->update(['is_demo' => true]);
        $this->command?->info("  + {$quotation->project->reference} / {$quotation->reference} — {$quotation->project->name}");

        return $quotation;
    }

    /** @param array<string, mixed> $spec */
    private function ensureInvoice(Quotation $quotation, array $spec, User $engineer): void
    {
        if (Invoice::where('quotation_id', $quotation->id)->where('status', '!=', 'cancelled')->exists()) {
            return;
        }

        $quotation->update(['status' => 'approved']);
        $invoices = app(InvoiceService::class);
        $invoice = $invoices->createFromQuotation($quotation, [
            'issue_date' => now()->subDays(10)->toDateString(),
            'due_date' => now()->addDays(20)->toDateString(),
            'deposit_requested_pct' => $spec['deposit_pct'],
            'payment_terms' => 'Acompte à la commande, solde à la mise en service. (Conditions de démonstration)',
        ], $engineer);

        $invoices->recordPayment($invoice, [
            'paid_at' => now()->subDays(7)->toDateString(),
            'currency' => 'USD',
            'amount' => round($invoice->total_ttc_usd * $spec['deposit_pct'] / 100, 2),
            'method' => 'mobile_money',
            'provider' => 'M-Pesa',
            'transaction_reference' => 'DEMO-'.$quotation->reference,
            'is_deposit' => true,
            'notes' => 'Paiement de démonstration.',
        ], $engineer);

        $this->command?->info("  + {$invoice->reference} — facture avec acompte de {$spec['deposit_pct']} %");
    }

    /** @return list<array<string, mixed>> */
    private function scenarios(): array
    {
        $finance = ['price_currency' => 'USD', 'labor_cost_usd' => 600, 'transport_cost_usd' => 150, 'margin_pct' => 12, 'tax_pct' => 16];

        return [
            [
                'panel_model' => 'DS-450N',
                'quotation_status' => 'approved',
                'invoice' => ['deposit_pct' => 50],
                'data' => [
                    'client_name' => 'Démo — Centre de santé Kasapa',
                    'project_name' => 'Démo Planche Vive — Centre de santé',
                    'city' => 'Lubumbashi', 'country' => 'RD Congo', 'usage_type' => 'healthcare',
                    'hsp_hours_per_day' => 4.5, 'solar_data_source' => self::SOURCE, 'site_temp_min_c' => 8, 'site_temp_max_c' => 35,
                    'consumption_mode' => 'appliances',
                    'appliances' => [
                        ['name' => 'Réfrigérateur à vaccins', 'category' => 'medical', 'rated_power_w' => 120, 'quantity' => 1, 'daily_hours' => 24, 'utilization_factor' => 0.4, 'startup_factor' => 5, 'period' => 'all'],
                        ['name' => 'Éclairage LED', 'category' => 'lighting', 'rated_power_w' => 12, 'quantity' => 20, 'daily_hours' => 8, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
                        ['name' => 'Ordinateurs', 'category' => 'it_office', 'rated_power_w' => 65, 'quantity' => 3, 'daily_hours' => 8, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'day'],
                        ['name' => 'Concentrateur d\'oxygène', 'category' => 'medical', 'rated_power_w' => 350, 'quantity' => 1, 'daily_hours' => 6, 'utilization_factor' => 1, 'startup_factor' => 3, 'period' => 'day'],
                        ['name' => 'Pompe à eau', 'category' => 'motor', 'rated_power_w' => 750, 'quantity' => 1, 'daily_hours' => 2, 'utilization_factor' => 1, 'startup_factor' => 4, 'period' => 'day'],
                    ],
                    'system_type' => 'off_grid', 'phase_type' => 'single_phase', 'autonomy_days' => 1, 'bus_voltage_v' => 48,
                    'has_generator' => true, 'fuel_price_per_liter' => 1.6,
                ] + $finance,
            ],
            [
                'panel_model' => 'DS-550M',
                'quotation_status' => 'sent',
                'data' => [
                    'client_name' => 'Démo — École primaire Mont-Ngafula',
                    'project_name' => 'Démo — École primaire Mont-Ngafula',
                    'city' => 'Kinshasa', 'country' => 'RD Congo', 'usage_type' => 'commercial',
                    'hsp_hours_per_day' => 4.6, 'solar_data_source' => self::SOURCE, 'site_temp_min_c' => 17, 'site_temp_max_c' => 36,
                    'consumption_mode' => 'appliances',
                    'appliances' => [
                        ['name' => 'Éclairage des classes', 'category' => 'lighting', 'rated_power_w' => 18, 'quantity' => 40, 'daily_hours' => 6, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'day'],
                        ['name' => 'Ventilateurs plafonniers', 'category' => 'cooling', 'rated_power_w' => 75, 'quantity' => 12, 'daily_hours' => 6, 'utilization_factor' => 0.8, 'startup_factor' => 2, 'period' => 'day'],
                        ['name' => 'Salle informatique', 'category' => 'it_office', 'rated_power_w' => 65, 'quantity' => 10, 'daily_hours' => 5, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'day'],
                        ['name' => 'Vidéoprojecteur', 'category' => 'it_office', 'rated_power_w' => 250, 'quantity' => 1, 'daily_hours' => 4, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'day'],
                        ['name' => 'Éclairage de sécurité', 'category' => 'lighting', 'rated_power_w' => 20, 'quantity' => 6, 'daily_hours' => 11, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
                    ],
                    'system_type' => 'hybrid', 'phase_type' => 'single_phase', 'autonomy_days' => 0.5, 'bus_voltage_v' => 48,
                    'grid_tariff_per_kwh' => 0.12, 'grid_availability_hours_per_day' => 10, 'has_generator' => false,
                ] + $finance,
            ],
            [
                'panel_model' => 'DS-450N',
                'quotation_status' => 'draft',
                'data' => [
                    'client_name' => 'Démo — Boutique & domicile Himbi',
                    'project_name' => 'Démo — Boutique & domicile Himbi',
                    'city' => 'Goma', 'country' => 'RD Congo', 'usage_type' => 'residential',
                    'hsp_hours_per_day' => 4.3, 'solar_data_source' => self::SOURCE, 'site_temp_min_c' => 12, 'site_temp_max_c' => 28,
                    'consumption_mode' => 'appliances',
                    'appliances' => [
                        ['name' => 'Congélateur boutique', 'category' => 'cooling', 'rated_power_w' => 150, 'quantity' => 1, 'daily_hours' => 24, 'utilization_factor' => 0.45, 'startup_factor' => 5, 'period' => 'all'],
                        ['name' => 'Éclairage LED', 'category' => 'lighting', 'rated_power_w' => 10, 'quantity' => 12, 'daily_hours' => 6, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
                        ['name' => 'Télévision', 'category' => 'other', 'rated_power_w' => 80, 'quantity' => 1, 'daily_hours' => 5, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
                        ['name' => 'Recharge téléphones & caisse', 'category' => 'it_office', 'rated_power_w' => 40, 'quantity' => 1, 'daily_hours' => 10, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'day'],
                    ],
                    'system_type' => 'off_grid', 'phase_type' => 'single_phase', 'autonomy_days' => 1.5, 'bus_voltage_v' => 48,
                    'has_generator' => true, 'fuel_price_per_liter' => 1.8,
                ] + $finance,
            ],
            [
                'panel_model' => 'DS-550M',
                'quotation_status' => 'sent',
                'data' => [
                    'client_name' => 'Démo — Coopérative maraîchère Luilu',
                    'project_name' => 'Démo — Pompage & chambre froide Luilu',
                    'city' => 'Kolwezi', 'country' => 'RD Congo', 'usage_type' => 'agricultural',
                    'hsp_hours_per_day' => 5.0, 'solar_data_source' => self::SOURCE, 'site_temp_min_c' => 6, 'site_temp_max_c' => 33,
                    'consumption_mode' => 'appliances',
                    'appliances' => [
                        ['name' => 'Pompe d\'irrigation', 'category' => 'motor', 'rated_power_w' => 1100, 'quantity' => 1, 'daily_hours' => 4, 'utilization_factor' => 1, 'startup_factor' => 3, 'period' => 'day'],
                        ['name' => 'Chambre froide', 'category' => 'cooling', 'rated_power_w' => 400, 'quantity' => 1, 'daily_hours' => 24, 'utilization_factor' => 0.5, 'startup_factor' => 4, 'period' => 'all'],
                        ['name' => 'Éclairage entrepôt', 'category' => 'lighting', 'rated_power_w' => 30, 'quantity' => 8, 'daily_hours' => 4, 'utilization_factor' => 1, 'startup_factor' => 1, 'period' => 'night'],
                    ],
                    'system_type' => 'off_grid', 'phase_type' => 'single_phase', 'autonomy_days' => 1, 'bus_voltage_v' => 48,
                    'has_generator' => true, 'fuel_price_per_liter' => 1.7,
                ] + $finance,
            ],
        ];
    }
}
