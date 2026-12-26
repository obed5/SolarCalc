<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Services;

use App\Domains\Administration\Models\ExchangeRate;
use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\LowVoltage\Services\LowVoltageStudyService;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Models\QuotationItem;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class QuotationService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly LowVoltageStudyService $lowVoltage,
    ) {}

    public function latestUsdCdfRate(int $organizationId): float
    {
        $rate = ExchangeRate::where('organization_id', $organizationId)
            ->where('base_currency', 'USD')
            ->where('quote_currency', 'CDF')
            ->latest('effective_date')
            ->latest('id')
            ->value('rate');

        return $rate ? (float) $rate : (float) config('solarcalc.default_exchange_rate_usd_cdf', 2850.0);
    }

    /** @param array<string, mixed> $data */
    public function create(Project $project, array $data, User $actor, bool $autoPopulateBom = true): Quotation
    {
        return DB::transaction(function () use ($project, $data, $actor, $autoPopulateBom): Quotation {
            $orgId = (int) $project->organization_id;
            $rate = isset($data['exchange_rate_usd_cdf'])
                ? (float) $data['exchange_rate_usd_cdf']
                : $this->latestUsdCdfRate($orgId);

            $quotation = Quotation::create([
                'organization_id' => $orgId,
                'project_id' => $project->id,
                'client_id' => $project->client_id,
                'reference' => $this->generateReference($orgId),
                'version_number' => 1,
                'title' => $data['title'],
                'status' => 'draft',
                'display_currency' => $data['display_currency'] ?? 'USD',
                'exchange_rate_usd_cdf' => $rate,
                'exchange_rate_date' => now()->toDateString(),
                'labor_cost_usd' => (float) ($data['labor_cost_usd'] ?? 0),
                'transport_cost_usd' => (float) ($data['transport_cost_usd'] ?? 0),
                'margin_pct' => (float) ($data['margin_pct'] ?? 15.0),
                'discount_pct' => (float) ($data['discount_pct'] ?? 0.0),
                'tax_pct' => (float) ($data['tax_pct'] ?? 16.0),
                'valid_until' => $data['valid_until'] ?? now()->addDays(30)->toDateString(),
                'notes' => $data['notes'] ?? null,
                'terms_text' => $data['terms_text'] ?? 'Devis estimatif valable 30 jours. Taux USD/CDF figé à la date d\'émission.',
                'created_by' => $actor->id,
            ]);

            if ($autoPopulateBom) {
                $this->populateFromProjectStudies($quotation, $project);
            }

            $quotation = $this->recalculateTotals($quotation);

            $this->activityLogger->log(
                action: 'quotation.created',
                description: "Devis créé : {$quotation->reference} ({$quotation->total_ttc_usd} USD)",
                subject: $quotation,
                actor: $actor,
                organizationId: $orgId,
            );

            return $quotation;
        });
    }

    /** @param array<string, mixed> $data */
    public function updateHeader(Quotation $quotation, array $data, User $actor): Quotation
    {
        return DB::transaction(function () use ($quotation, $data, $actor): Quotation {
            if ($data['status'] === 'sent' && $quotation->status !== 'sent') {
                $data += ['sent_at' => now(), 'sent_via' => 'manual'];
            }
            $quotation->update($data);
            $updated = $this->recalculateTotals($quotation);

            $this->activityLogger->log(
                action: 'quotation.updated',
                description: "Devis {$updated->reference} mis à jour ({$updated->total_ttc_usd} USD / {$updated->total_ttc_cdf} CDF)",
                subject: $updated,
                actor: $actor,
                organizationId: $updated->organization_id,
            );

            return $updated;
        });
    }

    /** Note un envoi (ou une relance) que l'utilisateur vient de faire depuis sa propre messagerie. */
    public function markSent(Quotation $quotation, string $via, User $actor): Quotation
    {
        return DB::transaction(function () use ($quotation, $via, $actor): Quotation {
            $followUp = $quotation->status === 'sent';
            $quotation->update(['status' => 'sent', 'sent_at' => now(), 'sent_via' => $via]);

            $label = ['whatsapp' => 'par WhatsApp', 'email' => 'par e-mail', 'other' => 'par un autre moyen'][$via];
            $this->activityLogger->log(
                action: $followUp ? 'quotation.followed_up' : 'quotation.sent',
                description: ($followUp ? 'Client relancé' : 'Devis envoyé')." $label : {$quotation->reference}",
                subject: $quotation,
                actor: $actor,
                organizationId: $quotation->organization_id,
            );

            return $quotation;
        });
    }

    /** @param array<string, mixed> $itemData */
    public function addItem(Quotation $quotation, array $itemData): Quotation
    {
        return DB::transaction(function () use ($quotation, $itemData): Quotation {
            $qty = (float) $itemData['quantity'];
            $unitPrice = (float) $itemData['unit_price_usd'];
            $margin = isset($itemData['margin_pct']) && $itemData['margin_pct'] !== '' ? (float) $itemData['margin_pct'] : null;
            $lineTotal = round($qty * $unitPrice * (1.0 + ($margin ?? 0.0) / 100.0), 2);

            $quotation->items()->create([
                'building_id' => $itemData['building_id'] ?? null,
                'equipment_item_id' => $itemData['equipment_item_id'] ?? null,
                'category' => $itemData['category'],
                'description' => $itemData['description'],
                'unit' => $itemData['unit'] ?? 'pièce',
                'quantity' => $qty,
                'unit_price_usd' => $unitPrice,
                'margin_pct' => $margin,
                'line_total_usd' => $lineTotal,
                'sort_order' => ((int) $quotation->items()->max('sort_order')) + 1,
            ]);

            return $this->recalculateTotals($quotation);
        });
    }

    /** @param array<string, mixed> $itemData */
    public function updateItem(Quotation $quotation, QuotationItem $item, array $itemData): Quotation
    {
        return DB::transaction(function () use ($quotation, $item, $itemData): Quotation {
            $qty = (float) $itemData['quantity'];
            $unitPrice = (float) $itemData['unit_price_usd'];
            $margin = isset($itemData['margin_pct']) && $itemData['margin_pct'] !== '' ? (float) $itemData['margin_pct'] : null;
            $lineTotal = round($qty * $unitPrice * (1.0 + ($margin ?? 0.0) / 100.0), 2);

            $item->update([
                'description' => $itemData['description'] ?? $item->description,
                'unit' => $itemData['unit'] ?? $item->unit,
                'quantity' => $qty,
                'unit_price_usd' => $unitPrice,
                'margin_pct' => $margin,
                'line_total_usd' => $lineTotal,
            ]);

            return $this->recalculateTotals($quotation);
        });
    }

    public function removeItem(Quotation $quotation, QuotationItem $item): Quotation
    {
        return DB::transaction(function () use ($quotation, $item): Quotation {
            $item->delete();

            return $this->recalculateTotals($quotation);
        });
    }

    /**
     * Imports equipment BOM counts and calibrated cable lengths (m) from the latest versions
     * of the project's electrical schematics and architectural floorplans into the quotation.
     */
    public function syncFromDiagramBom(Quotation $quotation, User $actor): int
    {
        return DB::transaction(function () use ($quotation, $actor): int {
            $diagrams = Diagram::where('project_id', $quotation->project_id)
                ->with(['building:id,code', 'versions' => fn ($q) => $q->orderByDesc('version_number')->limit(1)])
                ->get();

            $addedCount = 0;
            $sort = ((int) $quotation->items()->max('sort_order')) + 1;

            foreach ($diagrams as $diagram) {
                $latest = $diagram->versions->first();
                if (! $latest) {
                    continue;
                }
                $bCode = $diagram->building?->code ?? 'BAT';

                // 1. Import placed symbols BOM
                foreach (($latest->bom_extract_json ?? []) as $row) {
                    $qty = (float) ($row['quantity'] ?? 0);
                    $name = (string) ($row['name'] ?? $row['symbolType'] ?? '');
                    if ($qty <= 0 || $name === '') {
                        continue;
                    }
                    $desc = "[{$bCode} / {$diagram->title}] {$name}";
                    if ($quotation->items()->where('description', $desc)->exists()) {
                        continue;
                    }
                    $quotation->items()->create([
                        'building_id' => $diagram->building_id,
                        'category' => 'equipment',
                        'description' => $desc,
                        'unit' => 'pièce',
                        'quantity' => $qty,
                        'unit_price_usd' => 0.00,
                        'line_total_usd' => 0.00,
                        'sort_order' => $sort++,
                    ]);
                    $addedCount++;
                }

                // 2. Import calibrated cable meters from netlist_json.cableTotals
                foreach (($latest->netlist_json['cableTotals'] ?? []) as $cable) {
                    $meters = (float) ($cable['totalMeters'] ?? 0);
                    $spec = (string) ($cable['cableSpec'] ?? 'Câble');
                    if ($meters <= 0) {
                        continue;
                    }
                    $desc = "[{$bCode} / {$diagram->title}] Métré câble : {$spec}";
                    if ($quotation->items()->where('description', $desc)->exists()) {
                        continue;
                    }
                    // Add 10% routing margin rounded up to nearest integer meter
                    $qtyMeters = ceil($meters * 1.10);
                    $quotation->items()->create([
                        'building_id' => $diagram->building_id,
                        'category' => 'equipment',
                        'description' => $desc,
                        'unit' => 'mètre',
                        'quantity' => $qtyMeters,
                        'unit_price_usd' => 0.00,
                        'line_total_usd' => 0.00,
                        'sort_order' => $sort++,
                    ]);
                    $addedCount++;
                }
            }

            if ($addedCount > 0) {
                $this->recalculateTotals($quotation);
                $this->activityLogger->log(
                    action: 'quotation.synced_diagram_bom',
                    description: "{$addedCount} ligne(s) BOM & métrés câbles importée(s) depuis les schémas dans {$quotation->reference}",
                    subject: $quotation,
                    actor: $actor,
                    organizationId: $quotation->organization_id,
                );
            }

            return $addedCount;
        });
    }

    public function recalculateTotals(Quotation $quotation): Quotation
    {
        $items = $quotation->items()->get();
        $subtotalEquipment = 0.0;
        $extraLines = 0.0;

        foreach ($items as $item) {
            if ($item->category === 'equipment') {
                $subtotalEquipment += (float) $item->line_total_usd;
            } else {
                $extraLines += (float) $item->line_total_usd;
            }
        }

        $baseCost = $subtotalEquipment + $extraLines + (float) $quotation->labor_cost_usd + (float) $quotation->transport_cost_usd;
        $withMargin = $baseCost * (1.0 + ((float) $quotation->margin_pct / 100.0));
        $afterDiscount = $withMargin * (1.0 - ((float) $quotation->discount_pct / 100.0));
        $totalHtUsd = round($afterDiscount, 2);
        $taxUsd = round($totalHtUsd * ((float) $quotation->tax_pct / 100.0), 2);
        $totalTtcUsd = round($totalHtUsd + $taxUsd, 2);
        $totalTtcCdf = round($totalTtcUsd * (float) $quotation->exchange_rate_usd_cdf, 2);

        $quotation->update([
            'subtotal_equipment_usd' => round($subtotalEquipment, 2),
            'total_ht_usd' => $totalHtUsd,
            'tax_amount_usd' => $taxUsd,
            'total_ttc_usd' => $totalTtcUsd,
            'total_ttc_cdf' => $totalTtcCdf,
        ]);

        return $quotation->refresh();
    }

    private function populateFromProjectStudies(Quotation $quotation, Project $project): void
    {
        $sort = 1;
        foreach ($project->buildings as $building) {
            $pvRun = CalculationRun::where('building_id', $building->id)
                ->where('module_type', 'pv_sizing')
                ->where('is_current', true)
                ->first();
            if ($pvRun && ! empty($pvRun->outputs_json['panel_count'])) {
                $panelId = $pvRun->parent_run_ids_json['panel_equipment_id'] ?? null;
                $panel = $panelId ? EquipmentItem::find($panelId) : null;
                $qty = (int) $pvRun->outputs_json['panel_count'];
                $unitPrice = (float) ($panel?->unit_price_usd ?? 0);
                $quotation->items()->create([
                    'building_id' => $building->id,
                    'equipment_item_id' => $panel?->id,
                    'category' => 'equipment',
                    'description' => sprintf('[%s] Panneaux PV : %s', $building->code, $panel ? "{$panel->manufacturer} {$panel->model}" : 'Panneau PV'),
                    'unit' => $panel?->unit_label ?? 'panneau',
                    'quantity' => $qty,
                    'unit_price_usd' => $unitPrice,
                    'line_total_usd' => round($qty * $unitPrice, 2),
                    'sort_order' => $sort++,
                ]);
            }

            $batRun = CalculationRun::where('building_id', $building->id)
                ->where('module_type', 'battery_sizing')
                ->where('is_current', true)
                ->first();
            if ($batRun && ! empty($batRun->outputs_json['total_modules'])) {
                $batId = $batRun->parent_run_ids_json['battery_equipment_id'] ?? null;
                $bat = $batId ? EquipmentItem::find($batId) : null;
                $qty = (int) $batRun->outputs_json['total_modules'];
                $unitPrice = (float) ($bat?->unit_price_usd ?? 0);
                $quotation->items()->create([
                    'building_id' => $building->id,
                    'equipment_item_id' => $bat?->id,
                    'category' => 'equipment',
                    'description' => sprintf('[%s] Batteries : %s', $building->code, $bat ? "{$bat->manufacturer} {$bat->model}" : 'Module batterie'),
                    'unit' => $bat?->unit_label ?? 'module',
                    'quantity' => $qty,
                    'unit_price_usd' => $unitPrice,
                    'line_total_usd' => round($qty * $unitPrice, 2),
                    'sort_order' => $sort++,
                ]);
            }

            $compRun = CalculationRun::where('building_id', $building->id)
                ->where('module_type', 'compatibility')
                ->where('is_current', true)
                ->first();
            if ($compRun && ! empty($compRun->parent_run_ids_json['inverter_equipment_id'])) {
                $inv = EquipmentItem::find($compRun->parent_run_ids_json['inverter_equipment_id']);
                if ($inv) {
                    $unitPrice = (float) ($inv->unit_price_usd ?? 0);
                    $quotation->items()->create([
                        'building_id' => $building->id,
                        'equipment_item_id' => $inv->id,
                        'category' => 'equipment',
                        'description' => sprintf('[%s] Onduleur : %s %s', $building->code, $inv->manufacturer, $inv->model),
                        'unit' => $inv->unit_label,
                        'quantity' => 1,
                        'unit_price_usd' => $unitPrice,
                        'line_total_usd' => round($unitPrice, 2),
                        'sort_order' => $sort++,
                    ]);
                }
            }

            foreach ($this->lowVoltage->quotationLines($building) as $line) {
                $quotation->items()->create([...$line, 'sort_order' => $sort++]);
            }
        }
    }

    private function generateReference(int $organizationId): string
    {
        $year = now()->format('Y');
        $count = Quotation::withTrashed()
            ->where('organization_id', $organizationId)
            ->whereYear('created_at', $year)
            ->count() + 1;

        do {
            $ref = sprintf('DEV-%s-%04d', $year, $count);
            $exists = Quotation::withTrashed()->where('organization_id', $organizationId)->where('reference', $ref)->exists();
            $count++;
        } while ($exists);

        return $ref;
    }
}
