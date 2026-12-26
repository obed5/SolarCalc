<?php

declare(strict_types=1);

namespace App\Domains\LowVoltage\Services;

use App\Domains\Buildings\Models\Building;
use App\Domains\EnergyConsumption\Models\Appliance;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Engine\Electrical\RoomElectricalEngine;
use App\Engine\LowVoltage\VideoSurveillanceEngine;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Études courants faibles : lien avec le bilan énergétique, le devis et le rapport. */
class LowVoltageStudyService
{
    /** @var array<string, string> module de calcul => libellé */
    public const MODULES = [
        VideoSurveillanceEngine::MODULE_TYPE => 'Vidéosurveillance',
        'access_control' => 'Contrôle d’accès',
        'intrusion_alarm' => 'Alarme intrusion',
        'intercom' => 'Interphonie',
        'fire_detection' => 'Détection incendie',
    ];

    /** Toutes les études qui produisent une liste de matériel pour le devis et le rapport. */
    public const MATERIAL_MODULES = [RoomElectricalEngine::MODULE_TYPE => 'Électricité par pièce'] + self::MODULES;

    /** Catégories du catalogue proposées pour chaque étude. */
    public const EQUIPMENT_CATEGORIES = [
        VideoSurveillanceEngine::MODULE_TYPE => ['camera', 'video_recorder', 'storage_disk', 'network', 'cable'],
        'access_control' => ['access_control', 'battery', 'accessory', 'cable'],
        'intrusion_alarm' => ['intrusion_alarm', 'battery', 'accessory', 'cable'],
        'intercom' => ['intercom', 'access_control', 'battery', 'accessory', 'cable'],
        'fire_detection' => ['fire_detection', 'battery', 'accessory', 'cable'],
    ];

    /**
     * @param  array<string, string>  $modules
     * @return Collection<string, CalculationRun> études en vigueur du bâtiment, dans l'ordre des modules
     */
    public function currentRuns(Building $building, array $modules = self::MODULES): Collection
    {
        $runs = CalculationRun::where('building_id', $building->id)
            ->where('is_current', true)
            ->whereIn('module_type', array_keys($modules))
            ->get()->keyBy('module_type');

        return collect(array_keys($modules))
            ->filter(fn (string $m): bool => $runs->has($m))
            ->mapWithKeys(fn (string $m): array => [$m => $runs[$m]]);
    }

    /**
     * Remplace dans le bilan énergétique les appareils issus de cette étude ; les autres ne sont pas touchés.
     *
     * @return int nombre de lignes écrites
     */
    public function syncEnergy(Building $building, CalculationRun $run): int
    {
        return DB::transaction(function () use ($building, $run): int {
            $building->appliances()->where('source_module', $run->module_type)->delete();
            $loads = $run->outputs_json['loads'] ?? [];
            foreach ($loads as $load) {
                Appliance::create([
                    'building_id' => $building->id,
                    'source_module' => $run->module_type,
                    'name' => mb_substr((string) $load['name'], 0, 255),
                    'category' => 'it_office',
                    'load_type' => 'AC',
                    'rated_power_w' => $load['power_w'],
                    'voltage_v' => $building->phase_type === 'three_phase' ? 230 : $building->nominal_voltage_v,
                    'power_factor' => 0.9,
                    'startup_factor' => 1,
                    'quantity' => (int) $load['quantity'],
                    'daily_hours' => 24,
                    'usage_days_per_week' => 7,
                    'utilization_factor' => 1,
                    'simultaneity_factor' => 1,
                    'priority' => 'critical',
                    'notes' => sprintf('Ajouté depuis l’étude %s v%d.', self::MODULES[$run->module_type], $run->version_number),
                ]);
            }

            return count($loads);
        });
    }

    /**
     * Matériel des études d'un bâtiment, prêt pour les lignes d'un devis. Un article sans prix reste à 0.
     *
     * @return array<int, array<string, mixed>>
     */
    public function quotationLines(Building $building): array
    {
        $lines = [];
        foreach ($this->currentRuns($building, self::MATERIAL_MODULES) as $run) {
            if (in_array($run->status, ['invalid', 'incomplete'], true)) {
                continue;
            }
            foreach ($run->outputs_json['bom'] ?? [] as $row) {
                $item = $row['equipment_item_id'] ? EquipmentItem::find($row['equipment_item_id']) : null;
                [$quantity, $unit, $price] = $this->sold($row, $item);
                $label = $row['label'].($item ? " : {$item->manufacturer} {$item->model}" : '');
                $lines[] = [
                    'building_id' => $building->id,
                    'equipment_item_id' => $item?->id,
                    'category' => 'equipment',
                    'description' => mb_substr("[{$building->code}] {$label}", 0, 255),
                    'unit' => $unit,
                    'quantity' => $quantity,
                    'unit_price_usd' => $price,
                    'line_total_usd' => round($quantity * $price, 2),
                ];
            }
        }

        return $lines;
    }

    /**
     * Quantité, unité et prix de vente. Un câble calculé en mètres mais vendu au rouleau est converti ;
     * si la longueur du rouleau est inconnue, le prix est laissé à 0 plutôt que faux.
     *
     * @param  array<string, mixed>  $row
     * @return array{0: float, 1: string, 2: float}
     */
    private function sold(array $row, ?EquipmentItem $item): array
    {
        $quantity = (float) $row['quantity'];
        $unit = (string) $row['unit'];
        if ($item === null) {
            return [$quantity, $unit, 0.0];
        }
        $price = (float) ($item->unit_price_usd ?? 0);
        if ($unit !== 'mètre') {
            return [$quantity, $item->unit_label, $price];
        }
        if (preg_match('/^m(è|e)?(tre)?s?$/iu', trim($item->unit_label))) {
            return [$quantity, $unit, $price];
        }
        $roll = $item->specs_json['roll_length_m'] ?? null;
        if (is_numeric($roll) && $roll > 0) {
            return [(float) ceil(round($quantity / (float) $roll, 6)), $item->unit_label, $price];
        }

        return [$quantity, $unit, 0.0];
    }
}
