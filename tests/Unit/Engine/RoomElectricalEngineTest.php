<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Electrical\DTO\RoomElectricalInput;
use App\Engine\Electrical\RoomElectricalEngine;
use App\Engine\Support\EngineResult;
use App\Engine\Support\NormProfileData;
use PHPUnit\Framework\TestCase;

class RoomElectricalEngineTest extends TestCase
{
    private function room(string $type, int $sockets, int $lights = 1, array $over = []): array
    {
        return $over + ['name' => ucfirst($type), 'type' => $type, 'quantity' => 1, 'area_m2' => 12.0, 'distance_m' => 10.0, 'sockets' => $sockets, 'lights' => $lights, 'switches' => $lights, 'data_outlets' => 0];
    }

    private function load(string $kind, float $power, array $over = []): array
    {
        return $over + ['name' => $kind, 'kind' => $kind, 'quantity' => 1, 'power_w' => $power, 'distance_m' => 10.0, 'three_phase' => false];
    }

    private function study(array $rooms, array $loads = [], array $options = []): EngineResult
    {
        return (new RoomElectricalEngine)->calculate(new RoomElectricalInput(...[...['rooms' => $rooms, 'loads' => $loads], ...$options]), new NormProfileData);
    }

    private function codes(array $issues): array
    {
        return array_column($issues, 'code');
    }

    public function test_apartment_circuits_board_and_material(): void
    {
        $o = $this->study([
            $this->room('living', 7, 1, ['area_m2' => 25.0, 'data_outlets' => 2]),
            $this->room('kitchen', 6),
            $this->room('bedroom', 3, 1, ['quantity' => 2]),
            $this->room('bathroom', 1),
        ], [$this->load('cooktop', 6000), $this->load('washer', 2200)])->outputs;

        // 73 m², 5 points : 2 circuits d'éclairage. Salon + Chambre 1 = 10 prises, + Chambre 2 = 13 > 12.
        $labels = array_column($o['circuits'], 'label');
        $this->assertSame(['Éclairage Living, Kitchen, Bedroom 1', 'Éclairage Bedroom 2, Bathroom', 'Prises Living, Bedroom 1', 'Prises Bedroom 2, Bathroom', 'Prises Kitchen', 'cooktop', 'washer'], $labels);
        $this->assertSame([10, 10, 20, 20, 20, 32, 20], array_column($o['circuits'], 'breaker_a'));
        $this->assertSame([1.5, 1.5, 2.5, 2.5, 2.5, 6.0, 2.5], array_column($o['circuits'], 'section_mm2'));
        $this->assertSame([20, 5], [$o['socket_count'], $o['light_count']]);

        // Plaque et lave-linge en type A, le reste en AC.
        $this->assertSame([['AC', 5], ['A', 2]], collect_groups($o['rcd_groups']));
        // AC : 0,5 × (10+10+20+20+20) = 40 A ; A : max(26, 32) = 32 → 40 A.
        $this->assertSame([40, 40], array_column($o['rcd_groups'], 'rating_a'));

        // 75 + 3 × 3600 × 20 % + 8200 × 70 % = 7975 W → 7975 / 207 = 38,5 A → 40 A.
        $this->assertSame(7.98, $o['demand_power_kw']);
        $this->assertSame(40, $o['main_breaker_a']);

        // Général 2 + parafoudre 2 + 2 ID × 2 + 7 disjoncteurs = 15 modules, 20 % libres → 2 rangées de 13.
        $this->assertSame([2, 15, 11], [$o['board']['rows'], $o['board']['used_modules'], $o['board']['free_modules']]);
        $drawn = array_sum(array_map(static fn (array $row): int => array_sum(array_column($row, 'modules')), $o['board']['layout']));
        $this->assertSame(15, $drawn);

        $bom = array_column($o['bom'], 'quantity', 'key');
        $this->assertSame(4.0, $bom['breaker_1pn_c_20']);
        $this->assertSame(20.0, $bom['socket']);
        $this->assertSame(11.0, $bom['wire_phase_6']); // 10 m + 10 %
        $this->assertSame($bom['wire_neutral_2_5'], $bom['wire_earth_2_5']);
        $this->assertSame(22.0, $bom['data_cable']); // 2 × 10 m + 10 %
    }

    public function test_a_large_room_is_split_and_limits_hold(): void
    {
        $o = $this->study([$this->room('professional', 30, 20)])->outputs;
        foreach ($o['circuits'] as $c) {
            $this->assertLessThanOrEqual($c['kind'] === 'lighting' ? 8 : 12, $c['points']);
            $this->assertGreaterThanOrEqual($c['breaker_a'], $c['ampacity_a']);
        }
        $this->assertSame(30, array_sum(array_column(array_filter($o['circuits'], fn ($c) => $c['kind'] === 'sockets'), 'points')));
        $this->assertGreaterThanOrEqual(2, count($o['rcd_groups'])); // jamais un seul différentiel
    }

    public function test_distance_heat_and_grouping_increase_the_section(): void
    {
        $near = $this->study([$this->room('bedroom', 3)])->outputs['circuits'][1];
        $far = $this->study([$this->room('bedroom', 3, 1, ['distance_m' => 60.0])])->outputs['circuits'][1];
        $grouped = $this->study([$this->room('bedroom', 3)], [], ['ambientTempC' => 35.0, 'groupedCircuits' => 3])->outputs['circuits'][1];
        $this->assertSame(2.5, $near['section_mm2']);
        $this->assertGreaterThan(2.5, $far['section_mm2']);
        $this->assertLessThanOrEqual(5.0, $far['voltage_drop_pct']);
        $this->assertGreaterThan(2.5, $grouped['section_mm2']);
    }

    public function test_rcd_never_exceeds_eight_circuits_nor_63_a_when_it_can_be_split(): void
    {
        $o = $this->study([$this->room('bedroom', 3)], [$this->load('water_heater', 3000, ['quantity' => 9])])->outputs;
        foreach ($o['rcd_groups'] as $g) {
            $this->assertLessThanOrEqual(8, count($g['circuits']));
            $this->assertLessThanOrEqual(63, $g['rating_a']);
        }
        $this->assertSame(count($o['circuits']), array_sum(array_map(fn ($g) => count($g['circuits']), $o['rcd_groups'])));
    }

    public function test_three_phase_shares_loads_between_phases(): void
    {
        $r = $this->study([$this->room('bedroom', 3)], [$this->load('air_conditioner', 1500, ['quantity' => 3]), $this->load('pump', 4000, ['three_phase' => true])], ['threePhase' => true]);
        $o = $r->outputs;
        $clims = array_filter($o['circuits'], fn ($c) => str_starts_with($c['label'], 'air_conditioner'));
        $this->assertEqualsCanonicalizing(['L1', 'L2', 'L3'], array_column($clims, 'phase'));
        $pump = array_values(array_filter($o['circuits'], fn ($c) => $c['three_phase']))[0];
        $this->assertSame('L1L2L3', $pump['phase']);
        $this->assertEqualsWithDelta(4000 / (sqrt(3) * 400 * 0.8), $pump['design_current_a'], 0.01);
        // Un différentiel monophasé ne mélange jamais deux phases.
        $phase = array_column($o['circuits'], 'phase', 'code');
        foreach ($o['rcd_groups'] as $g) {
            $this->assertCount(1, array_unique(array_map(fn ($c) => $phase[$c], $g['circuits'])));
        }
    }

    public function test_wiring_and_breaker_choices_change_the_material(): void
    {
        $rooms = [$this->room('bedroom', 3)];
        $loads = [$this->load('pump', 4000, ['three_phase' => true])];
        $wires = $this->study($rooms, $loads, ['threePhase' => true]);
        $w = array_column($wires->outputs['bom'], 'quantity', 'key');
        // Prises : 10 + 2 × 4 = 18 m ; pompe : 10 m sur 3 phases ; le tout + 10 %.
        $this->assertSame([53.0, 31.0, 31.0], [$w['wire_phase_2_5'], $w['wire_neutral_2_5'], $w['wire_earth_2_5']]);

        $cable = array_column($this->study($rooms, $loads, ['threePhase' => true, 'wiring' => 'cable'])->outputs['bom'], 'quantity', 'key');
        $this->assertSame([20.0, 11.0], [$cable['cable_3g_2_5'], $cable['cable_5g_2_5']]);
        $this->assertArrayNotHasKey('wire_phase_2_5', $cable);

        $single = $this->study($rooms, [], ['breakerPoles' => '1p']);
        $this->assertContains('SINGLE_POLE', $this->codes($single->warnings));
        $this->assertArrayHasKey('breaker_1p_c_20', array_column($single->outputs['bom'], null, 'key'));
        $double = $this->study($rooms, [], ['breakerPoles' => '2p'])->outputs['board'];
        $this->assertSame($single->outputs['board']['used_modules'] + 2, $double['used_modules']);
    }

    public function test_missing_or_impossible_inputs_are_reported(): void
    {
        $empty = $this->study([$this->room('toilet', 0, 0)]);
        $this->assertSame('incomplete', $empty->status);
        $this->assertSame([], $empty->outputs);

        $three = $this->study([$this->room('bedroom', 3)], [$this->load('pump', 4000, ['three_phase' => true])]);
        $this->assertSame('invalid', $three->status);

        $huge = $this->study([$this->room('bedroom', 3)], [$this->load('other', 90000)]);
        $this->assertSame('invalid', $huge->status);

        $few = $this->study([$this->room('living', 2, 1, ['area_m2' => 30.0])]);
        $this->assertContains('SOCKETS_BELOW_USUAL', $this->codes($few->warnings));
        $this->assertSame([5, 7, 7, null], [
            RoomElectricalEngine::minimumSockets('living', 12), RoomElectricalEngine::minimumSockets('living', 25),
            RoomElectricalEngine::minimumSockets('living', 60), RoomElectricalEngine::minimumSockets('professional', 60),
        ]);
    }
}

/** @return array<int, array{0: string, 1: int}> */
function collect_groups(array $groups): array
{
    $out = array_map(static fn (array $g): array => [$g['type'], count($g['circuits'])], $groups);
    usort($out, static fn (array $a, array $b): int => $b[1] <=> $a[1]);

    return $out;
}
