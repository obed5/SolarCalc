<?php

declare(strict_types=1);

namespace App\Engine\LowVoltage;

use App\Engine\LowVoltage\DTO\SecuritySystemInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

/** Contrôle d'accès, alarme, interphone, détection incendie : centrales, batteries de secours et câblage. */
final class SecuritySystemEngine
{
    /** @var array<string, array{panel: string, points: string}> */
    public const SYSTEMS = [
        'access_control' => ['panel' => 'Contrôleur d\'accès', 'points' => 'portes'],
        'intrusion_alarm' => ['panel' => 'Centrale d\'alarme', 'points' => 'zones'],
        'intercom' => ['panel' => 'Centrale / alimentation interphone', 'points' => 'postes'],
        'fire_detection' => ['panel' => 'Centrale de détection incendie', 'points' => 'détecteurs et déclencheurs'],
    ];

    /** Vieillissement et décharge rapide des batteries au plomb. */
    private const BATTERY_FACTOR = 1.25;

    private const CHARGER_EFFICIENCY = 0.80;

    /** Recharge visée : 80 % de la batterie en 24 h. */
    private const RECHARGE_A_PER_AH = 0.8 / 24;

    public function calculate(SecuritySystemInput $input): EngineResult
    {
        $issues = new IssueCollection;
        $meta = self::SYSTEMS[$input->system];
        $devices = array_values(array_filter($input->devices, static fn (array $d): bool => $d['quantity'] > 0));

        if ($devices === []) {
            $issues->addMissingData('NO_DEVICES', 'Indiquez la quantité d\'au moins un appareil pour lancer le calcul.');

            return $this->result($input, $issues, [], blocking: true);
        }

        // --- Centrales ------------------------------------------------------------------------
        $points = array_sum(array_map(static fn (array $d): int => $d['quantity'] * $d['points'], $devices));
        $panels = 1;
        if ($input->panelCapacity !== null) {
            $panels = max(1, (int) ceil($points / $input->panelCapacity));
        } else {
            $issues->addMissingData('PANEL_CAPACITY_UNKNOWN', sprintf('Capacité de la centrale non renseignée : une seule est comptée. Vérifiez qu\'elle accepte %d %s.', $points, $meta['points']));
        }

        // --- Courants, batteries, alimentation --------------------------------------------------
        $standbyMa = $input->panelStandbyMa !== null ? $panels * $input->panelStandbyMa : 0.0;
        $alarmMa = $panels * ($input->panelAlarmMa ?? $input->panelStandbyMa ?? 0.0);
        $unknown = $input->panelStandbyMa === null ? [$meta['panel']] : [];
        foreach ($devices as $d) {
            if ($d['standby_ma'] === null) {
                $unknown[] = $d['name'];

                continue;
            }
            $standbyMa += $d['quantity'] * $d['standby_ma'];
            $alarmMa += $d['quantity'] * max($d['standby_ma'], $d['alarm_ma'] ?? 0.0);
        }

        $batteryAh = $supplyA = $batteries = $powerW = null;
        $loads = [];
        if ($unknown !== []) {
            $issues->addMissingData('CURRENT_UNKNOWN', 'Courant au repos non renseigné : '.implode(', ', $unknown).'. La batterie, l\'alimentation et la consommation ne sont pas calculées (saisissez 0 pour un appareil sans alimentation).');
        } else {
            $perPanelAh = ($standbyMa / 1000 * $input->standbyHours + $alarmMa / 1000 * $input->alarmMinutes / 60) * self::BATTERY_FACTOR / $panels;
            $batteryAh = $input->standbyHours > 0 ? round($perPanelAh, 2) : 0.0;
            $strings = $batteryAh > 0 ? (int) ceil(round($perPanelAh / $input->batteryUnitAh, 6)) : 0;
            $batteries = $panels * $strings * intdiv($input->supplyVoltageV, 12);
            $supplyA = round($alarmMa / 1000 / $panels + $strings * $input->batteryUnitAh * self::RECHARGE_A_PER_AH, 2);
            $powerW = round($standbyMa / 1000 * $input->supplyVoltageV / self::CHARGER_EFFICIENCY, 1);
            if ($powerW > 0) {
                $loads[] = ['name' => $meta['panel'].' et appareils', 'quantity' => 1, 'power_w' => $powerW];
            }
            $issues->addAssumption('BATTERY_FACTOR', 'Batterie majorée de 25 % pour le vieillissement.');
            $issues->addAssumption('SUPPLY', 'Alimentation calculée pour tous les appareils en action en même temps, plus la recharge de 80 % de la batterie en 24 h ; rendement de 80 % supposé.');
            if ($batteryAh > 0) {
                $issues->addAssumption('AUTONOMY', sprintf('Secours choisi : %s h au repos, puis %s min en action.', $this->n($input->standbyHours), $this->n($input->alarmMinutes)));
            }
        }

        $cableM = (float) ceil(round(array_sum(array_map(static fn (array $d): float => $d['quantity'] * $d['avg_cable_m'], $devices)) * (1 + $input->cableSlackPct / 100), 6));

        if ($input->system === 'fire_detection') {
            $issues->addWarning('FIRE_DESIGN', 'Le nombre et l\'emplacement des détecteurs, déclencheurs et sirènes ne sont pas vérifiés ici : ils doivent être fixés et validés par un professionnel qualifié selon la réglementation applicable (CEN/TS 54-14 ou équivalent). Le câble doit résister au feu là où elle l\'exige.');
        }
        if ($input->system === 'access_control') {
            $issues->addWarning('EMERGENCY_EXIT', 'Chaque porte d\'évacuation doit s\'ouvrir librement de l\'intérieur, même sans courant et en cas d\'alarme incendie.');
        }
        $issues->addAssumption('VOLTAGE_DROP', 'Chute de tension dans les câbles non calculée : à vérifier pour les appareils éloignés, surtout serrures et sirènes.');

        $ids = $input->equipmentIds;
        $bom = [$this->line('panel', $meta['panel'], $panels, 'pièce', $ids['panel'] ?? null)];
        foreach ($devices as $i => $d) {
            $bom[] = $this->line("device_{$i}", $d['name'], $d['quantity'], 'pièce', $d['equipment_item_id']);
        }
        if ($batteries) {
            $bom[] = $this->line('battery', sprintf('Batterie 12 V %s Ah', $this->n($input->batteryUnitAh)), $batteries, 'pièce', $ids['battery'] ?? null);
        }
        if ($cableM > 0) {
            $bom[] = $this->line('cable', $input->system === 'fire_detection' ? 'Câble de détection incendie' : 'Câble courants faibles', $cableM, 'mètre', $ids['cable'] ?? null);
        }

        return $this->result($input, $issues, [
            'device_count' => array_sum(array_column($devices, 'quantity')),
            'point_count' => $points,
            'panel_count' => $panels,
            'standby_current_a' => $unknown === [] ? round($standbyMa / 1000, 3) : null,
            'alarm_current_a' => $unknown === [] ? round($alarmMa / 1000, 3) : null,
            'battery_ah_per_panel' => $batteryAh,
            'battery_count' => $batteries,
            'supply_current_a' => $supplyA,
            'total_power_w' => $powerW,
            'daily_energy_kwh' => $powerW !== null ? round($powerW * 24 / 1000, 2) : null,
            'cable_m' => $cableM,
            'loads' => $loads,
            'bom' => $bom,
        ]);
    }

    /** @return array<string, mixed> */
    private function line(string $key, string $label, float $quantity, string $unit, ?int $equipmentId): array
    {
        return ['key' => $key, 'label' => $label, 'quantity' => $quantity, 'unit' => $unit, 'equipment_item_id' => $equipmentId];
    }

    private function n(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, ',', ' '), '0'), ',');
    }

    /** @param array<string, mixed> $outputs */
    private function result(SecuritySystemInput $input, IssueCollection $issues, array $outputs, bool $blocking = false): EngineResult
    {
        $standard = match ($input->system) {
            'access_control' => 'IEC 60839-11-2 (cadre)',
            'intrusion_alarm' => 'EN 50131-1 (cadre)',
            'fire_detection' => 'EN 54-4 (cadre)',
            default => 'IEC 62820-3-1 (cadre)',
        };

        return new EngineResult(
            moduleType: $input->system,
            status: $issues->resolveStatus($blocking),
            inputs: $input->toArray(),
            units: ['battery_ah_per_panel' => 'Ah', 'supply_current_a' => 'A', 'total_power_w' => 'W', 'daily_energy_kwh' => 'kWh/j', 'cable_m' => 'm'],
            outputs: $outputs,
            summaryMetrics: array_intersect_key($outputs, array_flip(['device_count', 'panel_count', 'total_power_w'])),
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'STANDBY_BATTERY',
                    'name' => 'Batterie de secours par centrale',
                    'expression' => 'C = 1,25 × (I_repos · t_repos + I_action · t_action)',
                    'variables' => 'I [A], t [h], C [Ah]',
                    'limits' => 'Courants à relever sur les fiches ; température ambiante normale.',
                    'standard_ref' => $standard,
                ],
                [
                    'code' => 'SUPPLY_CURRENT',
                    'name' => 'Courant de l\'alimentation',
                    'expression' => 'I = I_action + 0,8 · C_installée / 24',
                    'variables' => 'C_installée [Ah]',
                    'standard_ref' => $standard,
                ],
            ],
        );
    }
}
