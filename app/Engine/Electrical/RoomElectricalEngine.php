<?php

declare(strict_types=1);

namespace App\Engine\Electrical;

use App\Engine\Electrical\DTO\RoomElectricalInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;
use App\Engine\Support\NormProfileData;

/** Installation intérieure pièce par pièce : circuits, câbles, différentiels, tableau et liste du matériel. */
final class RoomElectricalEngine
{
    public const MODULE_TYPE = 'room_electrical';

    /**
     * Quantités proposées. Logement : minimum usuel de la NF C 15-100, à titre indicatif.
     * Local professionnel : aucune règle de quantité, `sockets` reste nul et l'utilisateur saisit.
     *
     * @var array<string, array{label: string, sockets: int|null, m2_per_socket: float|null, sockets_large: int|null, large_from_m2: float|null, data_outlets: int|null, lights: int|null}>
     */
    public const ROOM_TYPES = [
        'living' => ['label' => 'Salon / séjour', 'sockets' => 5, 'm2_per_socket' => 4.0, 'sockets_large' => 7, 'large_from_m2' => 28.0, 'data_outlets' => 2, 'lights' => 1],
        'kitchen' => ['label' => 'Cuisine', 'sockets' => 6, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 0, 'lights' => 1],
        'bedroom' => ['label' => 'Chambre', 'sockets' => 3, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 1, 'lights' => 1],
        'bathroom' => ['label' => 'Salle de bain', 'sockets' => 1, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 0, 'lights' => 1],
        'toilet' => ['label' => 'Toilettes', 'sockets' => 0, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 0, 'lights' => 1],
        'hallway' => ['label' => 'Entrée / couloir', 'sockets' => 1, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 0, 'lights' => 1],
        'outdoor' => ['label' => 'Extérieur', 'sockets' => 0, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 0, 'lights' => 1],
        'other' => ['label' => 'Autre pièce / dépôt', 'sockets' => 1, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => 0, 'lights' => 1],
        'professional' => ['label' => 'Bureau, magasin, classe…', 'sockets' => null, 'm2_per_socket' => null, 'sockets_large' => null, 'large_from_m2' => null, 'data_outlets' => null, 'lights' => null],
    ];

    /**
     * Appareils sur circuit dédié : calibre et section de départ, à augmenter selon la puissance.
     * `continuous` : appareil qui fonctionne longtemps à pleine puissance.
     *
     * @var array<string, array{label: string, breaker_a: int, section_mm2: float, type_a: bool, motor: bool, continuous: bool}>
     */
    public const LOAD_KINDS = [
        'cooktop' => ['label' => 'Plaque de cuisson / cuisinière', 'breaker_a' => 32, 'section_mm2' => 6.0, 'type_a' => true, 'motor' => false, 'continuous' => false],
        'oven' => ['label' => 'Four', 'breaker_a' => 20, 'section_mm2' => 2.5, 'type_a' => false, 'motor' => false, 'continuous' => false],
        'washer' => ['label' => 'Lave-linge', 'breaker_a' => 20, 'section_mm2' => 2.5, 'type_a' => true, 'motor' => false, 'continuous' => false],
        'water_heater' => ['label' => 'Chauffe-eau', 'breaker_a' => 20, 'section_mm2' => 2.5, 'type_a' => false, 'motor' => false, 'continuous' => true],
        'air_conditioner' => ['label' => 'Climatiseur', 'breaker_a' => 16, 'section_mm2' => 2.5, 'type_a' => true, 'motor' => true, 'continuous' => true],
        'freezer' => ['label' => 'Congélateur / réfrigérateur', 'breaker_a' => 16, 'section_mm2' => 2.5, 'type_a' => false, 'motor' => true, 'continuous' => false],
        'pump' => ['label' => 'Pompe à eau', 'breaker_a' => 16, 'section_mm2' => 2.5, 'type_a' => true, 'motor' => true, 'continuous' => false],
        'ev_charger' => ['label' => 'Borne de voiture électrique', 'breaker_a' => 20, 'section_mm2' => 2.5, 'type_a' => true, 'motor' => false, 'continuous' => true],
        'other' => ['label' => 'Autre appareil', 'breaker_a' => 16, 'section_mm2' => 2.5, 'type_a' => true, 'motor' => false, 'continuous' => false],
    ];

    private const LIGHTS_PER_CIRCUIT = 8;

    private const KITCHEN_SOCKETS_PER_CIRCUIT = 6;

    private const CIRCUITS_PER_RCD = 8;

    private const RCD_RATINGS_A = [25, 40, 63, 80, 100, 125];

    private const REACTANCE_OHM_PER_M = 0.00008;

    public function calculate(RoomElectricalInput $input, NormProfileData $norm): EngineResult
    {
        $issues = new IssueCollection;
        $units = $this->expandRooms($input);
        $points = array_sum(array_map(static fn (array $r): int => $r['sockets'] + $r['lights'], $units));
        $loads = array_values(array_filter($input->loads, static fn (array $l): bool => $l['quantity'] > 0));

        if ($points === 0 && $loads === []) {
            $issues->addMissingData('NO_POINTS', 'Indiquez au moins une prise, un point lumineux ou un appareil dédié pour lancer le calcul.');

            return $this->result($input, $issues, [], $norm, blocking: true);
        }
        if (! $input->threePhase && array_filter($loads, static fn (array $l): bool => $l['three_phase']) !== []) {
            $issues->addError('THREE_PHASE_UNAVAILABLE', 'Un appareil triphasé est prévu alors que le bâtiment est en monophasé.');

            return $this->result($input, $issues, [], $norm);
        }

        $this->checkRooms($input, $issues);

        // --- Circuits -----------------------------------------------------------------------------
        $specs = [...$this->lightingCircuits($input, $units), ...$this->socketCircuits($input, $units), ...$this->loadCircuits($input, $loads)];
        $circuits = [];
        foreach ($specs as $i => $spec) {
            $circuits[] = $this->sizeCircuit($spec, $i + 1, $input, $norm, $issues);
        }
        $circuits = $this->assignPhases($circuits, $input->threePhase);

        // --- Disjoncteur général ------------------------------------------------------------------
        $phases = $input->threePhase ? ['L1', 'L2', 'L3'] : ['L1'];
        $demandByPhase = array_fill_keys($phases, 0.0);
        foreach ($circuits as $c) {
            foreach ($phases as $phase) {
                if ($c['phase'] === $phase) {
                    $demandByPhase[$phase] += $c['demand_w'];
                } elseif ($c['phase'] === 'L1L2L3') {
                    $demandByPhase[$phase] += $c['demand_w'] / 3;
                }
            }
        }
        $demandW = array_sum($demandByPhase);
        $mainCurrentA = max($demandByPhase) / ($norm->nominalVoltageMonoV * 0.9);
        // Le général ne descend pas sous le plus gros départ, pour ne pas déclencher avant lui.
        $mainBreakerA = IecCableTables::nextStandardBreaker(max($mainCurrentA, ...array_column($circuits, 'breaker_a')));
        if ($mainBreakerA === null || $mainBreakerA > 125) {
            $issues->addWarning('MAIN_BREAKER_LARGE', 'Le courant général dépasse 125 A : prévoir une armoire et un disjoncteur de puissance, à étudier par un électricien.');
        }
        if ($input->threePhase && $demandW > 0) {
            $average = $demandW / 3;
            $imbalance = max(array_map(static fn (float $w): float => abs($w - $average) / $average * 100, $demandByPhase));
            if ($imbalance > $norm->phaseImbalanceWarnPct) {
                $issues->addWarning('PHASE_IMBALANCE', sprintf('Écart entre phases de %s %% (seuil %s %%) : répartissez les gros appareils ou choisissez du triphasé.', $this->n($imbalance), $this->n($norm->phaseImbalanceWarnPct)));
            }
        }

        // --- Différentiels et tableau -------------------------------------------------------------
        [$groups, $circuits] = $this->groupByRcd($circuits, $input, $issues);
        $board = $this->layoutBoard($groups, $circuits, $input, $mainBreakerA);

        // --- Câbles et matériel -------------------------------------------------------------------
        $dataOutlets = array_sum(array_column($units, 'data_outlets'));
        $bom = $this->bom($input, $units, $circuits, $groups, $board, $mainBreakerA, $dataOutlets);

        $this->addNotes($input, $norm, $issues, $units, $loads, $dataOutlets);

        return $this->result($input, $issues, [
            'room_count' => count($units),
            'total_area_m2' => round(array_sum(array_column($units, 'area_m2')), 1),
            'socket_count' => array_sum(array_column($units, 'sockets')),
            'light_count' => array_sum(array_column($units, 'lights')),
            'data_outlet_count' => $dataOutlets,
            'circuit_count' => count($circuits),
            'demand_power_kw' => round($demandW / 1000, 2),
            'demand_by_phase_kw' => array_map(static fn (float $w): float => round($w / 1000, 2), $demandByPhase),
            'main_current_a' => round($mainCurrentA, 1),
            'main_breaker_a' => $mainBreakerA,
            'circuits' => $circuits,
            'rcd_groups' => $groups,
            'board' => $board,
            'bom' => $bom,
        ], $norm);
    }

    /**
     * Prises minimales indicatives d'une pièce ; null quand aucune règle ne s'applique.
     */
    public static function minimumSockets(string $type, float $areaM2): ?int
    {
        $rule = self::ROOM_TYPES[$type];
        if ($rule['sockets'] === null || $rule['m2_per_socket'] === null) {
            return $rule['sockets'];
        }

        return $areaM2 > $rule['large_from_m2']
            ? $rule['sockets_large']
            : max($rule['sockets'], (int) ceil($areaM2 / $rule['m2_per_socket']));
    }

    /** @return array<int, array<string, mixed>> une ligne par pièce réelle */
    private function expandRooms(RoomElectricalInput $input): array
    {
        $units = [];
        foreach ($input->rooms as $room) {
            for ($i = 1; $i <= $room['quantity']; $i++) {
                $units[] = [...$room, 'name' => $room['quantity'] > 1 ? "{$room['name']} {$i}" : $room['name']];
            }
        }

        return $units;
    }

    private function checkRooms(RoomElectricalInput $input, IssueCollection $issues): void
    {
        foreach ($input->rooms as $room) {
            if ($room['quantity'] < 1) {
                continue;
            }
            $min = self::minimumSockets($room['type'], $room['area_m2']);
            if ($min !== null && $room['sockets'] < $min) {
                $issues->addWarning('SOCKETS_BELOW_USUAL', sprintf('%s : %d prise(s) prévue(s), %d conseillées pour un logement (repère NF C 15-100).', $room['name'], $room['sockets'], $min));
            }
            if ($room['lights'] === 0) {
                $issues->addWarning('NO_LIGHT', "{$room['name']} : aucun point lumineux prévu.");
            }
        }
    }

    /** @return array<int, array<string, mixed>> */
    private function lightingCircuits(RoomElectricalInput $input, array $units): array
    {
        $total = array_sum(array_column($units, 'lights'));
        $area = array_sum(array_column($units, 'area_m2'));
        $max = self::LIGHTS_PER_CIRCUIT;
        if ($area > 35 && $total > 1) {
            $max = min($max, (int) ceil($total / 2)); // au moins deux circuits d'éclairage
        }

        return array_map(fn (array $c): array => [
            ...$c,
            'kind' => 'lighting',
            'label' => 'Éclairage '.$c['rooms'],
            'power_w' => $c['points'] * $input->lightPointW,
            'demand_w' => $c['points'] * $input->lightPointW,
            'power_factor' => 0.95,
            'min_breaker_a' => 10,
            'min_section_mm2' => 1.5,
        ], $this->fill($units, 'lights', $max));
    }

    /** @return array<int, array<string, mixed>> */
    private function socketCircuits(RoomElectricalInput $input, array $units): array
    {
        [$breaker, $section, $max] = $input->socketCircuit === '16' ? [16, 1.5, 8] : [20, 2.5, 12];
        $kitchens = array_values(array_filter($units, static fn (array $u): bool => $u['type'] === 'kitchen'));
        $others = array_values(array_filter($units, static fn (array $u): bool => $u['type'] !== 'kitchen'));

        $make = fn (array $c, int $in, float $mm2): array => [
            ...$c,
            'kind' => 'sockets',
            'label' => 'Prises '.$c['rooms'],
            // Même convention que le calculateur « Prises » : 80 % du calibre, 3 600 W au plus.
            'power_w' => min($in * 230 * 0.8, 3600.0),
            'demand_w' => min($in * 230 * 0.8, 3600.0) * $input->socketDiversityPct / 100,
            'power_factor' => 0.9,
            'min_breaker_a' => $in,
            'min_section_mm2' => $mm2,
        ];

        return [
            ...array_map(static fn (array $c): array => $make($c, $breaker, $section), $this->fill($others, 'sockets', $max)),
            ...array_map(static fn (array $c): array => $make($c, 20, 2.5), $this->fill($kitchens, 'sockets', self::KITCHEN_SOCKETS_PER_CIRCUIT)),
        ];
    }

    /** @return array<int, array<string, mixed>> un circuit par appareil */
    private function loadCircuits(RoomElectricalInput $input, array $loads): array
    {
        $specs = [];
        foreach ($loads as $load) {
            $kind = self::LOAD_KINDS[$load['kind']];
            for ($i = 1; $i <= $load['quantity']; $i++) {
                $specs[] = [
                    'kind' => 'dedicated',
                    'load_kind' => $load['kind'],
                    'label' => $load['quantity'] > 1 ? "{$load['name']} {$i}" : $load['name'],
                    'rooms' => '',
                    'points' => 1,
                    'distance_m' => $load['distance_m'],
                    'power_w' => $load['power_w'],
                    'demand_w' => $load['power_w'] * $input->loadDiversityPct / 100,
                    'power_factor' => $kind['motor'] ? 0.8 : 0.95,
                    // En triphasé le courant par phase est réparti : on part du plus petit calibre usuel.
                    'min_breaker_a' => $load['three_phase'] ? 16 : $kind['breaker_a'],
                    'min_section_mm2' => $load['three_phase'] ? 2.5 : $kind['section_mm2'],
                    'three_phase' => $load['three_phase'],
                    'type_a' => $kind['type_a'],
                    'motor' => $kind['motor'],
                    'continuous' => $kind['continuous'],
                ];
            }
        }

        return $specs;
    }

    /**
     * Regroupe les points pièce après pièce, sans couper une pièce sauf si elle dépasse seule la limite.
     *
     * @return array<int, array{points: int, rooms: string, distance_m: float}>
     */
    private function fill(array $units, string $key, int $max): array
    {
        $circuits = [];
        $current = ['points' => 0, 'names' => [], 'distance_m' => 0.0];
        $close = function () use (&$circuits, &$current): void {
            if ($current['points'] > 0) {
                $circuits[] = ['points' => $current['points'], 'rooms' => implode(', ', $current['names']), 'distance_m' => $current['distance_m']];
            }
            $current = ['points' => 0, 'names' => [], 'distance_m' => 0.0];
        };
        foreach ($units as $unit) {
            $left = $unit[$key];
            while ($left > 0) {
                if ($current['points'] > 0 && $max < $current['points'] + $left) {
                    $close();
                }
                $take = min($left, $max);
                $current['points'] += $take;
                $current['names'][] = $unit['name'];
                $current['distance_m'] = max($current['distance_m'], $unit['distance_m']);
                $left -= $take;
            }
        }
        $close();

        return $circuits;
    }

    /** Calibre, section et chute de tension : Ib ≤ In ≤ Iz, et ΔU sous la limite du profil. */
    private function sizeCircuit(array $spec, int $number, RoomElectricalInput $input, NormProfileData $norm, IssueCollection $issues): array
    {
        $three = $spec['three_phase'] ?? false;
        $voltage = $three ? $norm->nominalVoltageTriV : $norm->nominalVoltageMonoV;
        $pf = $spec['power_factor'];
        $ib = $spec['power_w'] / (($three ? sqrt(3.0) : 1.0) * $voltage * $pf);
        $breaker = IecCableTables::nextStandardBreaker(max($ib, $spec['min_breaker_a']));
        $maxDrop = $spec['kind'] === 'lighting' ? $norm->maxVdropAcLightingPct : $norm->maxVdropAcOtherPct;
        $k = IecCableTables::temperatureFactor($input->ambientTempC, 'PVC') * IecCableTables::groupingFactor($input->groupedCircuits);
        $rho = IecCableTables::resistivity('Cu', 'PVC');

        $section = $iz = $drop = null;
        foreach ($breaker === null ? [] : IecCableTables::STANDARD_SECTIONS_MM2 as $candidate) {
            if ($candidate < $spec['min_section_mm2']) {
                continue;
            }
            $capacity = IecCableTables::baseAmpacity($candidate, 'Cu', 'PVC', 'B1', ! $three) * $k;
            $dropPct = ($three ? sqrt(3.0) : 2.0) * $ib * $spec['distance_m']
                * ($rho / $candidate * $pf + self::REACTANCE_OHM_PER_M * sqrt(1 - $pf * $pf)) / $voltage * 100;
            if ($capacity >= $breaker && $dropPct <= $maxDrop) {
                [$section, $iz, $drop] = [$candidate, round($capacity, 1), round($dropPct, 2)];
                break;
            }
        }
        $code = sprintf('C%02d', $number);
        if ($section === null) {
            $issues->addError('CIRCUIT_NOT_SIZED', "{$code} {$spec['label']} : aucune section de câble standard ne convient. Réduisez la puissance ou la distance.");
        } elseif ($section > $spec['min_section_mm2'] && $spec['kind'] !== 'dedicated') {
            $issues->addAssumption('SECTION_INCREASED', sprintf('%s : section portée à %s mm² (température, câbles groupés ou distance).', $code, $this->n($section)));
        }

        return [
            'code' => $code,
            'kind' => $spec['kind'],
            'label' => $spec['label'],
            'points' => $spec['points'],
            'distance_m' => $spec['distance_m'],
            'power_w' => round($spec['power_w'], 1),
            'demand_w' => $spec['demand_w'],
            'three_phase' => $three,
            'design_current_a' => round($ib, 2),
            'breaker_a' => $breaker ?? 0,
            'breaker_curve' => ($spec['motor'] ?? false) ? 'D' : 'C',
            'section_mm2' => $section,
            'ampacity_a' => $iz,
            'voltage_drop_pct' => $drop,
            'rcd_type' => $input->rcdPolicy === 'all_a' || ($spec['type_a'] ?? false) ? 'A' : 'AC',
            'continuous' => $spec['continuous'] ?? false,
            'cable_m' => $this->cableLength($spec, $input),
        ];
    }

    private function cableLength(array $spec, RoomElectricalInput $input): float
    {
        $between = $spec['kind'] === 'dedicated' ? 0 : ($spec['points'] - 1) * $input->metersPerPoint;
        // Descente vers l'interrupteur : comptée une fois par point lumineux.
        $switches = $spec['kind'] === 'lighting' ? $spec['points'] * $input->metersPerPoint : 0;

        return round(($spec['distance_m'] + $between + $switches) * (1 + $input->cableSlackPct / 100), 1);
    }

    /** Chaque circuit monophasé va sur la phase la moins chargée, en commençant par les plus gros. */
    private function assignPhases(array $circuits, bool $threePhase): array
    {
        $sums = $threePhase ? ['L1' => 0.0, 'L2' => 0.0, 'L3' => 0.0] : ['L1' => 0.0];
        $order = array_keys($circuits);
        usort($order, static fn (int $a, int $b): int => $circuits[$b]['demand_w'] <=> $circuits[$a]['demand_w'] ?: $a <=> $b);
        foreach ($order as $i) {
            if ($circuits[$i]['three_phase']) {
                $circuits[$i]['phase'] = 'L1L2L3';

                continue;
            }
            $phase = (string) array_search(min($sums), $sums, true);
            $circuits[$i]['phase'] = $phase;
            $sums[$phase] += $circuits[$i]['demand_w'];
        }

        return $circuits;
    }

    /**
     * Au plus 8 circuits par différentiel 30 mA, regroupés par type (A / AC) et par phase.
     *
     * @return array{0: array<int, array<string, mixed>>, 1: array<int, array<string, mixed>>}
     */
    private function groupByRcd(array $circuits, RoomElectricalInput $input, IssueCollection $issues): array
    {
        $families = [];
        foreach ($circuits as $i => $c) {
            $families[$c['phase'].'|'.$c['rcd_type']][] = $i;
        }
        ksort($families);
        if (count($families) === 1 && count($circuits) > 1) {
            $minimum = 2; // une panne ne doit pas couper tout le logement
        }

        $groups = [];
        foreach ($families as $family => $members) {
            [$phase, $type] = explode('|', $family);
            $count = max($minimum ?? 1, (int) ceil(count($members) / self::CIRCUITS_PER_RCD));
            do {
                $split = array_fill(0, $count, []);
                foreach ($members as $rank => $i) {
                    $split[$rank % $count][] = $i;
                }
                $needs = array_map(fn (array $ids): float => $this->rcdLoad($circuits, $ids), $split);
                $fits = max($needs) <= 63;
            } while (! $fits && $count++ < count($members));

            foreach ($split as $n => $ids) {
                $rating = null;
                foreach (self::RCD_RATINGS_A as $candidate) {
                    if ($candidate >= $needs[$n]) {
                        $rating = $candidate;
                        break;
                    }
                }
                $code = 'ID'.(count($groups) + 1);
                if ($rating === null) {
                    $issues->addError('RCD_TOO_LARGE', "{$code} : courant supérieur à 125 A, à étudier dans une armoire séparée.");
                }
                foreach ($ids as $i) {
                    $circuits[$i]['rcd'] = $code;
                }
                $groups[] = [
                    'code' => $code,
                    'type' => $type,
                    'phase' => $phase,
                    'poles' => $phase === 'L1L2L3' ? 4 : 2,
                    'rating_a' => $rating,
                    'circuits' => array_map(static fn (int $i): string => $circuits[$i]['code'], $ids),
                ];
            }
        }

        return [$groups, $circuits];
    }

    /** Somme des calibres : 100 % pour les appareils de longue durée, 50 % pour les autres. */
    private function rcdLoad(array $circuits, array $ids): float
    {
        $sum = 0.0;
        $largest = 0;
        foreach ($ids as $i) {
            $sum += $circuits[$i]['breaker_a'] * ($circuits[$i]['continuous'] ? 1.0 : 0.5);
            $largest = max($largest, $circuits[$i]['breaker_a']);
        }

        return max($sum, (float) $largest);
    }

    /** @return array{rows: int, row_modules: int, used_modules: int, free_modules: int, layout: array<int, array<int, array<string, mixed>>>} */
    private function layoutBoard(array $groups, array $circuits, RoomElectricalInput $input, ?int $mainBreakerA): array
    {
        $byCode = array_column($circuits, null, 'code');
        $poles = $input->threePhase ? 4 : 2;
        $blocks = [[['kind' => 'main', 'label' => 'Général '.($mainBreakerA ? "{$mainBreakerA} A" : ''), 'modules' => $poles]]];
        if ($input->surgeProtection) {
            $blocks[0][] = ['kind' => 'spd', 'label' => 'Parafoudre', 'modules' => $poles];
        }
        foreach ($groups as $g) {
            $block = [['kind' => 'rcd', 'label' => "{$g['code']} {$g['rating_a']} A type {$g['type']}", 'modules' => $g['poles']]];
            foreach ($g['circuits'] as $code) {
                $block[] = ['kind' => 'breaker', 'label' => "{$code} {$byCode[$code]['breaker_a']} A", 'modules' => $this->breakerWidth($byCode[$code], $input)];
            }
            $blocks[] = $block;
        }

        $width = $input->rowModules;
        $rows = [[]];
        $free = $width;
        foreach ($blocks as $block) {
            $size = array_sum(array_column($block, 'modules'));
            if ($size > $free && $free < $width) {
                $rows[] = [];
                $free = $width;
            }
            foreach ($block as $device) {
                if ($device['modules'] > $free) {
                    $rows[] = [];
                    $free = $width;
                }
                $rows[array_key_last($rows)][] = $device;
                $free -= $device['modules'];
            }
        }
        $used = array_sum(array_map(static fn (array $b): int => array_sum(array_column($b, 'modules')), $blocks));
        while (count($rows) * $width < $used * (1 + $input->reservePct / 100)) {
            $rows[] = [];
        }

        return ['rows' => count($rows), 'row_modules' => $width, 'used_modules' => $used, 'free_modules' => count($rows) * $width - $used, 'layout' => $rows];
    }

    private function breakerPoles(array $circuit, RoomElectricalInput $input): string
    {
        return match (true) {
            $circuit['three_phase'] => '3P+N',
            $input->breakerPoles === '1p' => '1P',
            // Au-delà de 40 A, le 1P+N d'un module n'existe pas couramment.
            $input->breakerPoles === '2p', $circuit['breaker_a'] > 40 => '2P',
            default => '1P+N',
        };
    }

    private function breakerWidth(array $circuit, RoomElectricalInput $input): int
    {
        return ['1P' => 1, '1P+N' => 1, '2P' => 2, '3P+N' => 4][$this->breakerPoles($circuit, $input)];
    }

    /** @return array<int, array<string, mixed>> */
    private function bom(RoomElectricalInput $input, array $units, array $circuits, array $groups, array $board, ?int $mainBreakerA, int $dataOutlets): array
    {
        $lines = [];
        $add = function (string $key, string $label, float $quantity, string $unit = 'pièce', array $spec = []) use (&$lines, $input): void {
            if ($quantity <= 0) {
                return;
            }
            $lines[$key] ??= ['key' => $key, 'label' => $label, 'quantity' => 0.0, 'unit' => $unit, 'spec' => $spec, 'equipment_item_id' => $input->equipmentIds[$key] ?? null];
            $lines[$key]['quantity'] += $quantity;
        };
        $poles = $input->threePhase ? '4P' : '2P';
        $polesSpec = $input->threePhase ? ['4', '3P+N'] : ['2', '1P+N'];

        $rows = $board['rows'] > 1 ? "{$board['rows']} rangées" : '1 rangée';
        $add('enclosure', "Coffret {$rows} de {$board['row_modules']} modules", 1);
        $add('main_breaker_'.strtolower($poles).'_'.($mainBreakerA ?? 0), $mainBreakerA ? "Disjoncteur général {$poles} {$mainBreakerA} A" : "Disjoncteur général {$poles}, calibre à étudier", 1,
            spec: ['device' => 'breaker', 'poles' => $polesSpec, 'rating_a' => $mainBreakerA]);
        if ($input->surgeProtection) {
            $add('surge_protection_'.strtolower($poles), "Parafoudre {$poles} avec sa protection", 1, spec: ['device' => 'spd', 'poles' => $polesSpec]);
        }
        foreach ($groups as $g) {
            $rating = $g['rating_a'] ?? 0;
            $add("rcd_{$g['poles']}p_{$rating}_".strtolower($g['type']), "Interrupteur différentiel {$g['poles']}P {$rating} A 30 mA type {$g['type']}", 1,
                spec: ['device' => 'rcd', 'poles' => $g['poles'] === 4 ? ['4', '3P+N'] : ['2', '1P+N'], 'rating_a' => $rating, 'residual_current_ma' => 30, 'rcd_type' => $g['type']]);
        }
        foreach ($circuits as $c) {
            $p = $this->breakerPoles($c, $input);
            $key = 'breaker_'.strtolower(str_replace('+', '', $p)."_{$c['breaker_curve']}_{$c['breaker_a']}");
            $add($key, "Disjoncteur {$p} {$c['breaker_a']} A courbe {$c['breaker_curve']}", 1,
                spec: ['device' => 'breaker', 'poles' => ['1P' => ['1'], '1P+N' => ['1P+N'], '2P' => ['2'], '3P+N' => ['4', '3P+N']][$p], 'rating_a' => $c['breaker_a'], 'curve' => $c['breaker_curve']]);
        }
        foreach ($circuits as $c) {
            if ($c['section_mm2'] === null) {
                continue;
            }
            $mm2 = $this->n($c['section_mm2']);
            $id = str_replace(',', '_', $mm2);
            if ($input->wiring === 'cable') {
                $cores = $c['three_phase'] ? 5 : 3;
                $add("cable_{$cores}g_{$id}", "Câble cuivre {$cores}G{$mm2} mm²", $c['cable_m'], 'mètre', ['cores' => $cores, 'section_mm2' => $c['section_mm2']]);

                continue;
            }
            $wire = ['cores' => 1, 'section_mm2' => $c['section_mm2']];
            $add("wire_phase_{$id}", "Fil cuivre {$mm2} mm² phase (rouge, noir ou brun)", $c['cable_m'] * ($c['three_phase'] ? 3 : 1), 'mètre', $wire + ['colors' => ['rouge', 'noir', 'brun', 'marron']]);
            $add("wire_neutral_{$id}", "Fil cuivre {$mm2} mm² neutre (bleu)", $c['cable_m'], 'mètre', $wire + ['colors' => ['bleu']]);
            $add("wire_earth_{$id}", "Fil cuivre {$mm2} mm² terre (vert/jaune)", $c['cable_m'], 'mètre', $wire + ['colors' => ['vert/jaune']]);
        }
        $add('conduit', $input->wiring === 'cable' ? 'Gaine ou tube pour câbles' : 'Gaine ou tube pour fils', array_sum(array_column($circuits, 'cable_m')), 'mètre');
        $sockets = array_sum(array_column($units, 'sockets'));
        $switches = array_sum(array_column($units, 'switches'));
        $lights = array_sum(array_column($units, 'lights'));
        $add('socket', 'Prise de courant 2P+T 16 A', $sockets);
        $add('switch', 'Interrupteur', $switches);
        $add('light_point', 'Point lumineux (boîte, douille ou luminaire)', $lights);
        $add('data_outlet', 'Prise réseau RJ45', $dataOutlets);
        $add('wall_box', 'Boîte d\'encastrement', $sockets + $switches + $dataOutlets);
        $data = array_sum(array_map(static fn (array $u): float => $u['data_outlets'] * $u['distance_m'], $units));
        $add('data_cable', 'Câble réseau RJ45', $data * (1 + $input->cableSlackPct / 100), 'mètre');

        return array_values(array_map(static function (array $line): array {
            $line['quantity'] = (float) ceil(round($line['quantity'], 6));

            return $line;
        }, $lines));
    }

    private function addNotes(RoomElectricalInput $input, NormProfileData $norm, IssueCollection $issues, array $units, array $loads, int $dataOutlets): void
    {
        if (in_array('bathroom', array_column($units, 'type'), true)) {
            $issues->addWarning('BATHROOM', 'Salle de bain : respectez les distances de sécurité autour de la baignoire et de la douche, l\'indice IP du matériel et la liaison équipotentielle.');
        }
        if (in_array('ev_charger', array_column($loads, 'kind'), true)) {
            $issues->addWarning('EV_CHARGER', 'Borne de voiture : la notice peut exiger un différentiel réservé, ou une protection contre les courants continus (type B). À vérifier.');
        }
        $issues->addAssumption('ROOM_RULES', 'Nombre de prises et de points par circuit : repères usuels de la NF C 15-100 pour le logement. Ils sont indicatifs hors de France et doivent être validés par un électricien.');
        $issues->addAssumption('CIRCUIT_LIMITS', sprintf('Au plus %d points lumineux, %d prises (6 en cuisine) par circuit et 8 circuits par différentiel 30 mA.', self::LIGHTS_PER_CIRCUIT, $input->socketCircuit === '16' ? 8 : 12));
        $issues->addAssumption('CABLES', sprintf('Conducteurs cuivre PVC sous conduit (méthode B1), %s °C, %d circuit(s) groupé(s). Chute de tension limitée à %s %% en éclairage et %s %% ailleurs, pour la partie depuis ce tableau seulement.', $this->n($input->ambientTempC), $input->groupedCircuits, $this->n($norm->maxVdropAcLightingPct), $this->n($norm->maxVdropAcOtherPct)));
        $issues->addAssumption('DEMAND', sprintf('Puissance appelée : éclairage à 100 %%, prises à %s %% (3 600 W au plus par circuit), appareils dédiés à %s %%.', $this->n($input->socketDiversityPct), $this->n($input->loadDiversityPct)));
        $issues->addAssumption('CABLE_LENGTH', sprintf('Longueurs estimées : distance au tableau, puis %s m par point, et %s %% de chutes. À mesurer sur place avant achat.', $this->n($input->metersPerPoint), $this->n($input->cableSlackPct)));
        if ($input->breakerPoles === '1p') {
            $issues->addWarning('SINGLE_POLE', 'Disjoncteurs 1P : le neutre n\'est pas coupé par le disjoncteur du circuit. Coupez toujours le différentiel ou le général avant d\'intervenir, et vérifiez que ce choix est admis.');
        }
        $issues->addAssumption('NOT_INCLUDED', 'Non compris : câble d\'arrivée, prise de terre, peignes, borniers et petit matériel. Pouvoir de coupure et sélectivité à vérifier dans l\'étude électrique.');
        if ($dataOutlets > 0) {
            $issues->addAssumption('DATA', 'Chaque prise réseau a son propre câble jusqu\'au coffret de communication, supposé près du tableau.');
        }
    }

    private function n(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, ',', ' '), '0'), ',');
    }

    /** @param array<string, mixed> $outputs */
    private function result(RoomElectricalInput $input, IssueCollection $issues, array $outputs, NormProfileData $norm, bool $blocking = false): EngineResult
    {
        return new EngineResult(
            moduleType: self::MODULE_TYPE,
            status: $issues->resolveStatus($blocking),
            inputs: $input->toArray(),
            units: ['demand_power_kw' => 'kW', 'main_current_a' => 'A', 'main_breaker_a' => 'A', 'total_area_m2' => 'm²'],
            outputs: $outputs,
            summaryMetrics: array_intersect_key($outputs, array_flip(['circuit_count', 'main_breaker_a', 'demand_power_kw'])),
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'ROOM_CIRCUIT', 'name' => 'Protection et section d\'un circuit',
                    'expression' => 'Ib ≤ In ≤ Iz × kT × kG ; ΔU = b × Ib × L × (ρ/S × cos φ + x × sin φ)',
                    'variables' => 'Ib [A], In [A], Iz [A], L [m], S [mm²]',
                    'validity_conditions' => 'Cuivre PVC, méthode B1, charge supposée en bout de circuit.',
                    'limits' => 'Court-circuit et sélectivité non vérifiés ici.',
                    'standard_ref' => 'IEC 60364-5-52 / IEC 60364-4-43',
                ],
                [
                    'code' => 'ROOM_RCD', 'name' => 'Calibre d\'un différentiel',
                    'expression' => 'I_ID ≥ Σ In (longue durée) + 0,5 × Σ In (autres circuits)',
                    'variables' => 'In : calibre des disjoncteurs protégés [A]',
                    'validity_conditions' => '8 circuits au plus par différentiel 30 mA.',
                    'limits' => 'Repère usuel du logement.',
                    'standard_ref' => 'NF C 15-100 (indicatif)',
                ],
            ],
        );
    }
}
