<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Services;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;

/**
 * Dit si une fiche du catalogue contient les données exigées par les moteurs de dimensionnement.
 * Rien n'est supposé : la fiche est seulement signalée, avec les valeurs qui manquent.
 */
class EquipmentReadiness
{
    /** Une donnée indispensable manque : le calcul est impossible. */
    public const BLOCKED = 'blocked';

    /** Calcul possible, mais certaines vérifications sont ignorées ou reposent sur une hypothèse. */
    public const PARTIAL = 'partial';

    public const READY = 'ready';

    /** Convertisseur autonome dont la fiche ne donne aucune entrée solaire : à associer à un régulateur. */
    public const NO_PV_INPUT = 'no_pv_input';

    public const STATUSES = [self::BLOCKED, self::PARTIAL, self::READY, self::NO_PV_INPUT];

    private const PV_INPUT = ['max_dc_voltage_v', 'mppt_min_v', 'mppt_max_v', 'mppt_trackers'];

    /** Données sans lesquelles QuickSizingService et les moteurs s'arrêtent. */
    private const REQUIRED = [
        'pv_panel' => ['power_wp', 'voc_v', 'vmpp_v', 'isc_a', 'impp_a'],
        'battery' => ['nominal_voltage_v', 'capacity_ah', 'max_dod_pct'],
        'inverter' => ['rated_power_w', 'phase_type', ...self::PV_INPUT],
        'mppt_controller' => ['max_dc_voltage_v', 'max_charge_current_a'],
    ];

    /** Données lues par les moteurs, dont l'absence affaiblit le contrôle. */
    private const ADVISED = [
        'pv_panel' => ['temp_coeff_voc_pct', 'temp_coeff_vmpp_pct', 'noct_c', 'area_m2', 'weight_kg', 'max_series_fuse_a'],
        'battery' => ['chemistry', 'efficiency_pct', 'max_charge_current_a', 'max_discharge_current_a'],
        'inverter' => ['inverter_type', 'max_pv_power_w', 'mppt_max_current_a', 'mppt_max_isc_a'],
        'mppt_controller' => ['battery_voltage_v', 'max_pv_power_w'],
    ];

    /** Sans objet pour un onduleur réseau : il n'a ni batterie ni démarrage de moteurs à assurer seul. */
    private const ADVISED_BATTERY_INVERTER = ['surge_power_w', 'battery_voltage_v', 'max_charge_current_a', 'max_discharge_current_a'];

    /** @return array<int, string> */
    public static function categories(): array
    {
        return array_keys(self::REQUIRED);
    }

    /** @return array{status: string, missing_required: array<int, string>, missing_advised: array<int, string>}|null null = catégorie non dimensionnée (câble, protection…) */
    public function assess(EquipmentItem $item): ?array
    {
        if (! isset(self::REQUIRED[$item->category])) {
            return null;
        }

        $specs = $item->specs_json ?? [];
        if ($item->category === 'battery') {
            $specs['efficiency_pct'] = $item->batteryEfficiencyPct();
        }
        $missing = static fn (array $keys): array => array_values(array_filter($keys, static fn (string $k): bool => empty($specs[$k])));

        $advisedKeys = self::ADVISED[$item->category];
        if ($item->category === 'inverter' && ($specs['inverter_type'] ?? null) !== 'on_grid') {
            $advisedKeys = [...$advisedKeys, ...self::ADVISED_BATTERY_INVERTER];
        }
        $required = $missing(self::REQUIRED[$item->category]);
        $advised = $missing($advisedKeys);

        $status = match (true) {
            $item->category === 'inverter' && ($specs['inverter_type'] ?? null) === 'off_grid' && $required === self::PV_INPUT => self::NO_PV_INPUT,
            $required !== [] => self::BLOCKED,
            $advised !== [] => self::PARTIAL,
            default => self::READY,
        };

        return ['status' => $status, 'missing_required' => $required, 'missing_advised' => $advised];
    }
}
