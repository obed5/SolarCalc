<?php

declare(strict_types=1);

namespace App\Engine\LowVoltage;

use App\Engine\LowVoltage\DTO\VideoSurveillanceInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;

/** Vidéosurveillance : stockage, enregistreur, alimentation des caméras et câblage. */
final class VideoSurveillanceEngine
{
    public const MODULE_TYPE = 'video_surveillance';

    private const RECORDER_SIZES = [4, 8, 16, 32, 64];

    /** Pire cas IEEE 802.3af : 12,95 W à la caméra pour 15,4 W au switch. */
    private const POE_CABLE_EFFICIENCY = 12.95 / 15.4;

    /** Puissance garantie à la caméra selon la classe PoE. */
    private const POE_CLASSES = ['PoE (802.3af)' => 12.95, 'PoE+ (802.3at)' => 25.5, 'PoE++ type 3 (802.3bt)' => 51.0, 'PoE++ type 4 (802.3bt)' => 71.3];

    private const POWER_SUPPLY_EFFICIENCY = 0.85;

    /** Liaison cuivre fixe, hors cordons (100 m au total). */
    private const MAX_COPPER_LINK_M = 90.0;

    public function calculate(VideoSurveillanceInput $input): EngineResult
    {
        $issues = new IssueCollection;
        $isIp = $input->technology === 'ip';
        $cameraCount = array_sum(array_column($input->cameras, 'quantity'));

        if ($cameraCount < 1) {
            $issues->addMissingData('NO_CAMERAS', 'Ajoutez au moins une caméra pour lancer le calcul.');

            return $this->result($input, $issues, [], blocking: true);
        }

        // --- Débit et stockage ---------------------------------------------------------------
        $bitrate = 0.0;
        $dailyGb = 0.0;
        foreach ($input->cameras as $c) {
            $bitrate += $c['quantity'] * $c['bitrate_mbps'];
            $dailyGb += $c['quantity'] * $c['bitrate_mbps'] / 8 * 3600 * $c['hours_per_day'] / 1000;
        }
        $usefulTb = $dailyGb * $input->retentionDays / 1000;
        $requiredTb = $usefulTb * (1 + $input->storageMarginPct / 100);
        $copies = $input->mirrored ? 2 : 1;

        // --- Enregistreurs -------------------------------------------------------------------
        $channels = $input->recorderChannels;
        if ($channels === null) {
            $channels = self::RECORDER_SIZES[array_key_last(self::RECORDER_SIZES)];
            foreach (self::RECORDER_SIZES as $size) {
                if ($size >= $cameraCount) {
                    $channels = $size;
                    break;
                }
            }
        }
        $recorders = $this->units($cameraCount, $channels);
        if ($input->recorderMaxBandwidthMbps !== null) {
            $byBandwidth = $this->units($bitrate, $input->recorderMaxBandwidthMbps);
            if ($byBandwidth > $recorders) {
                $issues->addWarning('RECORDER_BANDWIDTH', sprintf('Le débit total (%s Mbit/s) dépasse ce qu\'un enregistreur accepte (%s Mbit/s) : %d enregistreurs prévus.', $this->n($bitrate), $this->n($input->recorderMaxBandwidthMbps), $byBandwidth));
                $recorders = $byBandwidth;
            }
        } else {
            $issues->addMissingData('RECORDER_BANDWIDTH_UNKNOWN', 'Débit entrant max de l\'enregistreur non renseigné : vérifiez qu\'il accepte '.$this->n($bitrate).' Mbit/s.');
        }

        $disksPerRecorder = $copies * $this->units($requiredTb / $recorders, $input->diskSizeTb);
        if ($input->recorderDiskBays !== null) {
            if ($input->recorderDiskBays < $copies) {
                $issues->addError('NO_BAY_FOR_MIRROR', 'La copie sur deux disques demande au moins 2 emplacements dans l\'enregistreur.');
            } elseif ($disksPerRecorder > $input->recorderDiskBays) {
                $perRecorderTb = intdiv($input->recorderDiskBays, $copies) * $input->diskSizeTb;
                $recorders = max($recorders, $this->units($requiredTb, $perRecorderTb));
                $disksPerRecorder = $copies * $this->units($requiredTb / $recorders, $input->diskSizeTb);
                $issues->addWarning('RECORDER_BAYS', sprintf('Les disques ne tiennent pas dans un seul enregistreur (%d emplacement(s)) : %d enregistreurs prévus. Des disques plus grands réduiraient ce nombre.', $input->recorderDiskBays, $recorders));
            }
        } else {
            $issues->addMissingData('RECORDER_BAYS_UNKNOWN', sprintf('Nombre d\'emplacements de disque non renseigné : vérifiez que l\'enregistreur accepte %d disque(s) de %s To.', $disksPerRecorder, $this->n($input->diskSizeTb)));
        }
        if ($input->recorderMaxDiskTb !== null && $input->diskSizeTb > $input->recorderMaxDiskTb) {
            $issues->addError('DISK_TOO_LARGE', sprintf('L\'enregistreur accepte des disques de %s To au maximum.', $this->n($input->recorderMaxDiskTb)));
        }
        $disks = $recorders * $disksPerRecorder;

        // --- Alimentation des caméras --------------------------------------------------------
        $powers = array_column($input->cameras, 'power_w');
        $powerKnown = ! in_array(null, $powers, true);
        if (! $powerKnown) {
            $issues->addMissingData('CAMERA_POWER_UNKNOWN', 'Puissance d\'au moins une caméra non renseignée : l\'alimentation et la consommation ne peuvent pas être calculées. Relevez la puissance maximale (infrarouge allumé) sur la fiche.');
        }
        $reserve = 1 + $input->powerReservePct / 100;
        $efficiency = $isIp ? self::POE_CABLE_EFFICIENCY : self::POWER_SUPPLY_EFFICIENCY;
        $cameraPowerW = $powerKnown ? array_sum(array_map(static fn (array $c): float => $c['quantity'] * $c['power_w'], $input->cameras)) : null;
        $sourcePowerW = $cameraPowerW !== null ? $cameraPowerW / $efficiency : null;

        $switches = 0;
        $powerSupplies = 0;
        $poeClass = null;
        if ($isIp) {
            $perSwitch = $input->switchPoePorts;
            if ($powerKnown) {
                $maxPower = max($powers);
                foreach (self::POE_CLASSES as $label => $limit) {
                    if ($maxPower <= $limit) {
                        $poeClass = $label;
                        break;
                    }
                }
                if ($poeClass === null) {
                    $issues->addError('POE_POWER_EXCEEDED', sprintf('Une caméra de %s W dépasse ce que le PoE peut fournir : prévoyez une alimentation séparée.', $this->n($maxPower)));
                }
                if ($input->switchPoeBudgetW !== null) {
                    // Compté sur la caméra la plus gourmande : valable quelle que soit la répartition.
                    $byBudget = $maxPower > 0 ? (int) floor($input->switchPoeBudgetW / ($maxPower / $efficiency * $reserve) + 1e-9) : $perSwitch;
                    if ($byBudget < 1) {
                        $issues->addError('POE_BUDGET_TOO_LOW', sprintf('Le switch (%s W PoE) ne peut pas alimenter une caméra de %s W avec la réserve choisie.', $this->n($input->switchPoeBudgetW), $this->n($maxPower)));
                    } elseif ($byBudget < $perSwitch) {
                        $issues->addWarning('POE_BUDGET_LIMIT', sprintf('La puissance PoE limite chaque switch à %d caméra(s) au lieu de %d ports.', $byBudget, $perSwitch));
                    }
                    $perSwitch = max(1, min($perSwitch, $byBudget));
                }
            }
            if ($input->switchPoeBudgetW === null) {
                $issues->addMissingData('POE_BUDGET_UNKNOWN', 'Puissance PoE totale du switch non renseignée : le nombre de switchs ne tient compte que des ports.');
            }
            $switches = $this->units($cameraCount, $perSwitch);
        } elseif ($cameraPowerW !== null) {
            $powerSupplies = $this->units($cameraPowerW / 12 * $reserve, $input->powerSupplyCurrentA);
        }

        // --- Câblage --------------------------------------------------------------------------
        $cableM = 0.0;
        foreach ($input->cameras as $c) {
            $cableM += $c['quantity'] * $c['avg_cable_m'];
            $longest = max($c['avg_cable_m'], $c['max_cable_m'] ?? 0.0);
            if ($isIp && $longest > self::MAX_COPPER_LINK_M) {
                $issues->addWarning('LINK_TOO_LONG', sprintf('« %s » : %s m de câble, au-delà des 90 m admis en cuivre. Prévoyez un switch intermédiaire ou une fibre optique.', $c['name'], $this->n($longest)));
            }
        }
        $cableM = (float) ceil(round($cableM * (1 + $input->cableSlackPct / 100), 6));

        // --- Consommation ---------------------------------------------------------------------
        $loads = [];
        if ($powerKnown) {
            foreach ($input->cameras as $c) {
                if ($c['quantity'] > 0 && $c['power_w'] > 0) {
                    $loads[] = ['name' => 'Caméra — '.$c['name'], 'quantity' => $c['quantity'], 'power_w' => round($c['power_w'] / $efficiency, 1)];
                }
            }
        }
        $devices = [['Enregistreur vidéo', $recorders, $input->recorderPowerW, 'RECORDER_POWER_UNKNOWN']];
        if ($isIp) {
            $devices[] = ['Switch PoE (hors caméras)', $switches, $input->switchPowerW, 'SWITCH_POWER_UNKNOWN'];
        }
        foreach ($devices as [$name, $quantity, $power, $code]) {
            if ($power === null) {
                $issues->addMissingData($code, "{$name} : puissance non renseignée, elle n'est pas comptée dans la consommation.");
            } elseif ($power > 0) {
                $loads[] = ['name' => $name, 'quantity' => $quantity, 'power_w' => $power];
            }
        }
        $totalPowerW = array_sum(array_map(static fn (array $l): float => $l['quantity'] * $l['power_w'], $loads));

        // --- Hypothèses -----------------------------------------------------------------------
        $issues->addAssumption('CONSTANT_BITRATE', 'Stockage calculé avec le débit saisi : réglez la même valeur maximale dans chaque caméra. La qualité, le nombre d\'images et le mouvement font varier le débit réel.');
        $issues->addAssumption('DECIMAL_TB', '1 To = 1 000 Go, comme sur l\'étiquette des disques.');
        if (array_filter($input->cameras, static fn (array $c): bool => $c['hours_per_day'] < 24)) {
            $issues->addAssumption('PARTIAL_RECORDING', 'Enregistrement partiel : le nombre d\'heures par jour est une estimation. Une activité plus forte réduit la durée de conservation.');
        }
        $issues->addAssumption('CAMERA_POWER_SOURCE', $isIp
            ? 'Pertes PoE dans le câble comptées au pire cas de la norme IEEE 802.3af (16 %).'
            : 'Alimentation 12 V supposée à 85 % de rendement. La chute de tension dans le câble des caméras éloignées reste à vérifier.');
        if (! $isIp) {
            $issues->addAssumption('COAX_LENGTH', 'Longueur maximale du câble coaxial non contrôlée : elle dépend de la résolution et du câble.');
        }

        $cameraWord = $isIp ? 'Caméra IP' : 'Caméra analogique HD';
        $bom = [];
        foreach ($input->cameras as $i => $c) {
            if ($c['quantity'] > 0) {
                $bom[] = $this->line("camera_{$i}", "{$cameraWord} — {$c['name']}", $c['quantity'], 'pièce', $c['equipment_item_id']);
            }
        }
        $ids = $input->equipmentIds;
        $bom[] = $this->line('recorder', sprintf('%s %d voies', $isIp ? 'Enregistreur NVR' : 'Enregistreur DVR', $channels), $recorders, 'pièce', $ids['recorder'] ?? null);
        $bom[] = $this->line('disk', sprintf('Disque dur vidéosurveillance %s To', $this->n($input->diskSizeTb)), $disks, 'pièce', $ids['disk'] ?? null);
        if ($isIp) {
            $bom[] = $this->line('switch', sprintf('Switch PoE %d ports', $input->switchPoePorts), $switches, 'pièce', $ids['switch'] ?? null);
            $bom[] = $this->line('connector', 'Connecteur RJ45', $cameraCount * 2, 'pièce', null);
        } else {
            if ($powerSupplies > 0) {
                $bom[] = $this->line('power_supply', sprintf('Alimentation 12 V DC %s A', $this->n($input->powerSupplyCurrentA)), $powerSupplies, 'pièce', null);
            }
            $bom[] = $this->line('connector', 'Connecteur BNC', $cameraCount * 2, 'pièce', null);
        }
        if ($cableM > 0) {
            $bom[] = $this->line('cable', $isIp ? 'Câble réseau cuivre Cat 6' : 'Câble coaxial + alimentation', $cableM, 'mètre', $ids['cable'] ?? null);
        }

        return $this->result($input, $issues, [
            'camera_count' => $cameraCount,
            'total_bitrate_mbps' => round($bitrate, 2),
            'daily_storage_gb' => round($dailyGb, 1),
            'useful_storage_tb' => round($usefulTb, 2),
            'required_storage_tb' => round($requiredTb, 2),
            'installed_storage_tb' => round($disks * $input->diskSizeTb, 2),
            'actual_retention_days' => $dailyGb > 0 ? (int) floor($disks / $copies * $input->diskSizeTb * 1000 / ($dailyGb * (1 + $input->storageMarginPct / 100)) + 1e-9) : null,
            'disk_count' => $disks,
            'recorder_count' => $recorders,
            'recorder_channels' => $channels,
            'switch_count' => $switches,
            'power_supply_count' => $powerSupplies,
            'poe_class' => $poeClass,
            'camera_source_power_w' => $sourcePowerW !== null ? round($sourcePowerW, 1) : null,
            'total_power_w' => round($totalPowerW, 1),
            'daily_energy_kwh' => round($totalPowerW * 24 / 1000, 2),
            'cable_m' => $cableM,
            'loads' => $loads,
            'bom' => $bom,
        ]);
    }

    /** Nombre entier d'unités ; l'arrondi évite qu'une division exacte donne une unité de trop. */
    private function units(float $need, float $capacity): int
    {
        return max(1, (int) ceil(round($need / $capacity, 6)));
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
    private function result(VideoSurveillanceInput $input, IssueCollection $issues, array $outputs, bool $blocking = false): EngineResult
    {
        return new EngineResult(
            moduleType: self::MODULE_TYPE,
            status: $issues->resolveStatus($blocking),
            inputs: $input->toArray(),
            units: ['total_bitrate_mbps' => 'Mbit/s', 'daily_storage_gb' => 'Go/j', 'required_storage_tb' => 'To', 'total_power_w' => 'W', 'daily_energy_kwh' => 'kWh/j', 'cable_m' => 'm'],
            outputs: $outputs,
            summaryMetrics: array_intersect_key($outputs, array_flip(['camera_count', 'required_storage_tb', 'total_power_w'])),
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'VIDEO_STORAGE',
                    'name' => 'Espace disque',
                    'expression' => 'S = Σ(N · D / 8 · 3600 · h) × jours × (1 + marge)',
                    'variables' => 'N (caméras), D [Mbit/s], h (heures enregistrées par jour)',
                    'limits' => 'Débit supposé constant.',
                    'standard_ref' => 'Calcul arithmétique (IEC 62676-4 pour les besoins)',
                ],
                [
                    'code' => 'VIDEO_POE',
                    'name' => 'Caméras par switch',
                    'expression' => 'n = min(ports, ⌊budget PoE / (P_max / 0,841 × (1 + réserve))⌋)',
                    'variables' => 'P_max [W] : caméra la plus gourmande',
                    'standard_ref' => 'IEEE 802.3af / at / bt',
                ],
                [
                    'code' => 'VIDEO_LINK',
                    'name' => 'Longueur de liaison cuivre',
                    'expression' => 'L ≤ 90 m fixe (100 m avec les cordons)',
                    'standard_ref' => 'ISO/IEC 11801-1',
                ],
            ],
        );
    }
}
