<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Services;

use App\Domains\Buildings\Models\Building;
use App\Domains\LowVoltage\Services\LowVoltageStudyService;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Models\QuotationItem;
use App\Domains\SolarSizing\Models\CalculationRun;
use Illuminate\Support\Collection;

/**
 * Vérifie que le matériel chiffré dans un devis correspond au dimensionnement calculé.
 * Un devis ne doit jamais s'écarter silencieusement de l'étude (puissance PV, stockage,
 * onduleur, pointe de démarrage).
 */
class QuotationConsistencyService
{
    public const ERROR = 'error';

    public const WARNING = 'warning';

    public const INFO = 'info';

    public const OK = 'ok';

    /** Tolérance d'arrondi avant de déclarer un sous-dimensionnement. */
    private const UNDER_TOLERANCE = 0.98;

    /**
     * @return array{status: string, checks: array<int, array<string, mixed>>, counts: array<string, int>}
     */
    public function check(Quotation $quotation): array
    {
        $quotation->loadMissing(['items.equipmentItem', 'project.buildings']);
        $buildings = $quotation->project?->buildings ?? collect();
        $checks = [];

        $singleBuildingId = $buildings->count() === 1 ? $buildings->first()->id : null;
        $itemsByBuilding = $quotation->items->groupBy(fn (QuotationItem $it) => $it->building_id ?? $singleBuildingId ?? 0);

        if ($buildings->count() > 1 && $itemsByBuilding->has(0)) {
            $checks[] = $this->make(self::INFO, 'UNASSIGNED_LINES', sprintf(
                '%d ligne(s) ne sont rattachées à aucun bâtiment : elles ne sont pas prises en compte dans les vérifications.',
                $itemsByBuilding->get(0)->count()
            ));
        }

        $unlinked = $quotation->items->where('category', 'equipment')->whereNull('equipment_item_id')->count();
        if ($unlinked > 0) {
            $checks[] = $this->make(self::INFO, 'UNLINKED_LINES', sprintf(
                '%d ligne(s) d\'équipement saisies librement (non liées au catalogue) ne peuvent pas être vérifiées techniquement.',
                $unlinked
            ));
        }

        foreach ($buildings as $building) {
            $checks = array_merge($checks, $this->checkBuilding($quotation, $building, $itemsByBuilding->get($building->id, collect())));
        }

        $counts = [self::ERROR => 0, self::WARNING => 0, self::INFO => 0, self::OK => 0];
        foreach ($checks as $c) {
            $counts[$c['severity']]++;
        }
        $status = $counts[self::ERROR] > 0 ? self::ERROR : ($counts[self::WARNING] > 0 ? self::WARNING : self::OK);

        return ['status' => $status, 'checks' => $checks, 'counts' => $counts];
    }

    /**
     * @param  Collection<int, QuotationItem>  $items
     * @return array<int, array<string, mixed>>
     */
    private function checkBuilding(Quotation $quotation, Building $building, Collection $items): array
    {
        $runs = CalculationRun::where('building_id', $building->id)
            ->where('is_current', true)
            ->whereIn('module_type', ['energy_balance', 'pv_sizing', 'battery_sizing', 'compatibility', ...array_keys(LowVoltageStudyService::MATERIAL_MODULES)])
            ->get()
            ->keyBy('module_type');

        $code = $building->code;
        $checks = [];

        if ($runs->isEmpty()) {
            return [$this->make(self::INFO, 'NO_STUDY', 'Aucune étude calculée : la cohérence du matériel ne peut pas être vérifiée.', $code)];
        }

        $energy = $runs->get('energy_balance');
        $pv = $runs->get('pv_sizing');
        $battery = $runs->get('battery_sizing');
        $compat = $runs->get('compatibility');

        // Études modifiées après la dernière mise à jour du devis
        $latestRunAt = $runs->max('created_at');
        if ($latestRunAt && $quotation->updated_at && $latestRunAt->gt($quotation->updated_at)) {
            $checks[] = $this->make(self::WARNING, 'STUDY_CHANGED_AFTER_QUOTE', 'L\'étude a été recalculée après la dernière mise à jour du devis : revérifiez les quantités.', $code);
        }

        foreach ($runs as $run) {
            if (in_array($run->status, ['invalid', 'incomplete'], true)) {
                $checks[] = $this->make(self::WARNING, 'STUDY_NOT_VALID', sprintf('Le calcul « %s » est %s : le devis repose sur une étude non validée.', LowVoltageStudyService::MATERIAL_MODULES[$run->module_type] ?? $run->module_type, $run->status === 'invalid' ? 'invalide' : 'incomplet'), $code);
            }
        }

        $byCategory = static fn (string $category) => $items->filter(fn (QuotationItem $it) => $it->equipmentItem?->category === $category);

        // --- Champ PV ----------------------------------------------------------------------
        if ($pv && isset($pv->outputs_json['required_pv_wp'])) {
            $requiredWp = (float) $pv->outputs_json['required_pv_wp'];
            $designWp = (float) ($pv->outputs_json['installed_pv_wp'] ?? $requiredWp);
            $quotedWp = $byCategory('pv_panel')->sum(fn (QuotationItem $it) => (float) $it->quantity * (float) ($it->equipmentItem->specs_json['power_wp'] ?? 0));

            if ($quotedWp <= 0) {
                $checks[] = $this->make(self::ERROR, 'PV_MISSING', sprintf('L\'étude prévoit %s Wc de panneaux, mais le devis n\'en contient aucun (lié au catalogue).', $this->n($designWp)), $code, ['required' => $requiredWp, 'quoted' => 0]);
            } elseif ($quotedWp < $requiredWp * self::UNDER_TOLERANCE) {
                $checks[] = $this->make(self::ERROR, 'PV_UNDERSIZED', sprintf('Puissance PV chiffrée %s Wc < besoin calculé %s Wc (%s %%) : la consommation ne sera pas couverte.', $this->n($quotedWp), $this->n($requiredWp), $this->n($quotedWp / $requiredWp * 100)), $code, ['required' => $requiredWp, 'quoted' => $quotedWp]);
            } elseif ($quotedWp > $designWp * 1.3) {
                $checks[] = $this->make(self::WARNING, 'PV_OVERSIZED', sprintf('Puissance PV chiffrée %s Wc > 130 %% de l\'étude (%s Wc) : vérifiez l\'onduleur/MPPT et le coût.', $this->n($quotedWp), $this->n($designWp)), $code, ['required' => $requiredWp, 'quoted' => $quotedWp]);
            } else {
                $checks[] = $this->make(self::OK, 'PV_OK', sprintf('Champ PV conforme : %s Wc chiffrés pour %s Wc requis.', $this->n($quotedWp), $this->n($requiredWp)), $code);
            }
        }

        // --- Stockage --------------------------------------------------------------------
        if ($battery && $building->system_type !== 'on_grid' && isset($battery->outputs_json['gross_energy_required_kwh'])) {
            $requiredKwh = (float) $battery->outputs_json['gross_energy_required_kwh'];
            // Les batteries de secours (alarme, accès, incendie) ne font pas partie du stockage solaire.
            $backup = $runs->only(array_keys(LowVoltageStudyService::MATERIAL_MODULES))
                ->flatMap(fn (CalculationRun $r) => $r->outputs_json['bom'] ?? [])
                ->where('key', 'battery')->whereNotNull('equipment_item_id')
                ->groupBy('equipment_item_id')->map(fn (Collection $rows): float => (float) $rows->sum('quantity'))->all();
            $quotedKwh = $byCategory('battery')->sum(function (QuotationItem $it) use (&$backup): float {
                $reserved = min((float) $it->quantity, $backup[$it->equipment_item_id] ?? 0.0);
                if ($reserved > 0) {
                    $backup[$it->equipment_item_id] -= $reserved;
                }
                $s = $it->equipmentItem->specs_json ?? [];
                $unitKwh = isset($s['energy_kwh'])
                    ? (float) $s['energy_kwh']
                    : ((float) ($s['nominal_voltage_v'] ?? 0) * (float) ($s['capacity_ah'] ?? 0)) / 1000.0;

                return ((float) $it->quantity - $reserved) * $unitKwh;
            });
            $autonomyDays = (float) ($battery->inputs_json['autonomy_days'] ?? 1);

            if ($quotedKwh <= 0) {
                $checks[] = $this->make(self::ERROR, 'BATTERY_MISSING', sprintf('L\'étude prévoit %s kWh de stockage, mais le devis ne contient aucune batterie (liée au catalogue).', $this->n($requiredKwh, 1)), $code, ['required' => $requiredKwh, 'quoted' => 0]);
            } elseif ($quotedKwh < $requiredKwh * self::UNDER_TOLERANCE) {
                $checks[] = $this->make(self::ERROR, 'BATTERY_UNDERSIZED', sprintf('Stockage chiffré %s kWh < besoin %s kWh : autonomie réelle ≈ %s j au lieu de %s j.', $this->n($quotedKwh, 1), $this->n($requiredKwh, 1), $this->n($autonomyDays * $quotedKwh / $requiredKwh, 2), $this->n($autonomyDays, 2)), $code, ['required' => $requiredKwh, 'quoted' => $quotedKwh]);
            } elseif ($quotedKwh > $requiredKwh * 1.5) {
                $checks[] = $this->make(self::WARNING, 'BATTERY_OVERSIZED', sprintf('Stockage chiffré %s kWh > 150 %% du besoin (%s kWh) : coût probablement excessif.', $this->n($quotedKwh, 1), $this->n($requiredKwh, 1)), $code, ['required' => $requiredKwh, 'quoted' => $quotedKwh]);
            } else {
                $checks[] = $this->make(self::OK, 'BATTERY_OK', sprintf('Stockage conforme : %s kWh chiffrés pour %s kWh requis.', $this->n($quotedKwh, 1), $this->n($requiredKwh, 1)), $code);
            }
        }

        // --- Onduleur ----------------------------------------------------------------------
        // Un chantier « courants faibles » seul est alimenté par l'installation existante : pas d'onduleur attendu.
        if ($energy && isset($energy->outputs_json['active_demand_power_w']) && $quotation->project?->activity !== 'low_voltage') {
            $demandW = (float) $energy->outputs_json['active_demand_power_w'];
            $peakW = (float) ($energy->outputs_json['peak_startup_power_w'] ?? $demandW);
            $inverters = $byCategory('inverter');
            $ratedW = $inverters->sum(fn (QuotationItem $it) => (float) $it->quantity * (float) ($it->equipmentItem->specs_json['rated_power_w'] ?? 0));
            $surgeKnown = $inverters->every(fn (QuotationItem $it) => isset($it->equipmentItem->specs_json['surge_power_w']));
            $surgeW = $inverters->sum(fn (QuotationItem $it) => (float) $it->quantity * (float) ($it->equipmentItem->specs_json['surge_power_w'] ?? 0));

            if ($inverters->isEmpty()) {
                $checks[] = $this->make(self::ERROR, 'INVERTER_MISSING', sprintf('Aucun onduleur (lié au catalogue) dans le devis pour une demande de %s W.', $this->n($demandW)), $code);
            } else {
                $ok = true;
                if ($ratedW < $demandW) {
                    $ok = false;
                    $checks[] = $this->make(self::ERROR, 'INVERTER_UNDERSIZED', sprintf('Puissance onduleur %s W < demande simultanée %s W.', $this->n($ratedW), $this->n($demandW)), $code, ['required' => $demandW, 'quoted' => $ratedW]);
                }
                if (! $surgeKnown) {
                    $ok = false;
                    $checks[] = $this->make(self::WARNING, 'INVERTER_SURGE_UNKNOWN', sprintf('Puissance de pointe de l\'onduleur non renseignée au catalogue : impossible de vérifier la pointe de démarrage (%s W).', $this->n($peakW)), $code);
                } elseif ($surgeW < $peakW) {
                    $ok = false;
                    $checks[] = $this->make(self::ERROR, 'INVERTER_SURGE_INSUFFICIENT', sprintf('Pointe de démarrage %s W > puissance crête onduleur %s W : risque de coupure au démarrage des moteurs/compresseurs.', $this->n($peakW), $this->n($surgeW)), $code, ['required' => $peakW, 'quoted' => $surgeW]);
                }
                if ($ratedW > max($demandW, 1.0) * 3.0) {
                    $checks[] = $this->make(self::WARNING, 'INVERTER_OVERSIZED', sprintf('Onduleur %s W > 3 × la demande (%s W) : rendement à faible charge dégradé et surcoût.', $this->n($ratedW), $this->n($demandW)), $code);
                }

                $verifiedId = $compat?->parent_run_ids_json['inverter_equipment_id'] ?? null;
                if ($verifiedId !== null && ! $inverters->contains(fn (QuotationItem $it) => (int) $it->equipment_item_id === (int) $verifiedId)) {
                    $ok = false;
                    $checks[] = $this->make(self::WARNING, 'INVERTER_NOT_VERIFIED', 'L\'onduleur chiffré n\'est pas celui vérifié dans l\'analyse de compatibilité (strings, MPPT, BMS) : relancez la compatibilité.', $code);
                }
                if ($compat && $compat->status === 'invalid') {
                    $ok = false;
                    $checks[] = $this->make(self::ERROR, 'COMPATIBILITY_FAILED', 'L\'analyse de compatibilité strings/onduleur/BMS est en échec.', $code);
                }
                if ($ok) {
                    $checks[] = $this->make(self::OK, 'INVERTER_OK', sprintf('Onduleur conforme : %s W nominal, %s W crête pour %s W de demande et %s W de pointe.', $this->n($ratedW), $this->n($surgeW), $this->n($demandW), $this->n($peakW)), $code);
                }
            }
        }

        // --- Matériel : quantités des études --------------------------------------------
        foreach (LowVoltageStudyService::MATERIAL_MODULES as $module => $label) {
            $bom = $runs->get($module)?->outputs_json['bom'] ?? [];
            if ($bom === [] || $runs[$module]->status === 'invalid') {
                continue;
            }
            $needs = collect($bom)->whereNotNull('equipment_item_id')->where('unit', 'pièce')->groupBy('equipment_item_id');
            $short = [];
            foreach ($needs as $id => $rows) {
                $quoted = (float) $items->where('equipment_item_id', $id)->sum('quantity');
                $needed = (float) $rows->sum('quantity');
                if ($quoted < $needed) {
                    $short[] = sprintf('%s (%s sur %s)', $rows->first()['label'], $this->n($quoted), $this->n($needed));
                }
            }
            if ($short !== []) {
                $checks[] = $this->make(self::WARNING, 'LOW_VOLTAGE_SHORT', "{$label} : quantités inférieures à l'étude — ".implode(', ', $short).'.', $code);
            } elseif ($needs->isNotEmpty()) {
                $checks[] = $this->make(self::OK, 'LOW_VOLTAGE_OK', "{$label} : les articles du catalogue correspondent à l'étude.", $code);
            } else {
                $checks[] = $this->make(self::INFO, 'LOW_VOLTAGE_UNLINKED', "{$label} : aucun article du catalogue choisi dans l'étude, quantités non vérifiées.", $code);
            }
        }

        return $checks;
    }

    /** @param array<string, mixed> $context */
    private function make(string $severity, string $code, string $message, ?string $buildingCode = null, array $context = []): array
    {
        return [
            'severity' => $severity,
            'code' => $code,
            'message' => $message,
            'building_code' => $buildingCode,
            'context' => $context,
        ];
    }

    private function n(float $value, int $decimals = 0): string
    {
        return number_format($value, $decimals, ',', ' ');
    }
}
