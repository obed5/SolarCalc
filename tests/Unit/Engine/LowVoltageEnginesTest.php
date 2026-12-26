<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\LowVoltage\DTO\SecuritySystemInput;
use App\Engine\LowVoltage\DTO\VideoSurveillanceInput;
use App\Engine\LowVoltage\SecuritySystemEngine;
use App\Engine\LowVoltage\VideoSurveillanceEngine;
use App\Engine\Support\EngineResult;
use PHPUnit\Framework\TestCase;

class LowVoltageEnginesTest extends TestCase
{
    /** @return array<string, mixed> */
    private function camera(int $quantity, float $mbps = 4, ?float $watts = 6, float $hours = 24, float $cable = 30, ?float $max = null): array
    {
        return ['name' => 'Zone', 'quantity' => $quantity, 'bitrate_mbps' => $mbps, 'hours_per_day' => $hours, 'power_w' => $watts, 'avg_cable_m' => $cable, 'max_cable_m' => $max, 'equipment_item_id' => null];
    }

    /** @param array<string, mixed> $options */
    private function video(array $cameras, array $options = []): EngineResult
    {
        return (new VideoSurveillanceEngine)->calculate(new VideoSurveillanceInput(...['cameras' => $cameras, ...$options]));
    }

    /** @return array<int, string> */
    private function codes(array $issues): array
    {
        return array_column(array_map(fn ($i) => (array) $i, $issues), 'code');
    }

    /** @return array<string, float> clé => quantité */
    private function quantities(EngineResult $r): array
    {
        return array_column($r->outputs['bom'], 'quantity', 'key');
    }

    public function test_storage_matches_the_hand_calculation(): void
    {
        // 8 caméras × 4 Mbit/s = 4 Mo/s, soit 345,6 Go/jour et 10,368 To en 30 jours.
        $r = $this->video([$this->camera(8)], ['storageMarginPct' => 0.0, 'diskSizeTb' => 4.0]);

        $this->assertSame(32.0, $r->outputs['total_bitrate_mbps']);
        $this->assertSame(345.6, $r->outputs['daily_storage_gb']);
        $this->assertSame(10.37, $r->outputs['required_storage_tb']);
        $this->assertSame(3, $r->outputs['disk_count']);
        $this->assertSame(34, $r->outputs['actual_retention_days']);
        $this->assertSame(8, $r->outputs['recorder_channels']);
        $this->assertSame(1, $r->outputs['recorder_count']);
        $this->assertSame(264.0, $r->outputs['cable_m']);
        $this->assertEquals(16, $this->quantities($r)['connector']);

        // Enregistrement 12 h par jour : moitié moins d'espace. Copie : deux fois plus de disques.
        $this->assertSame(5.18, $this->video([$this->camera(8, hours: 12)], ['storageMarginPct' => 0.0])->outputs['required_storage_tb']);
        $this->assertSame(6, $this->video([$this->camera(8)], ['storageMarginPct' => 0.0, 'mirrored' => true])->outputs['disk_count']);
    }

    public function test_recorders_follow_channels_bandwidth_and_disk_bays(): void
    {
        $this->assertSame(2, $this->video([$this->camera(20)], ['recorderChannels' => 16])->outputs['recorder_count']);
        $this->assertSame(2, $this->video([$this->camera(70, 1)])->outputs['recorder_count']);

        $bandwidth = $this->video([$this->camera(16, 8)], ['recorderChannels' => 16, 'recorderMaxBandwidthMbps' => 80.0]);
        $this->assertSame(2, $bandwidth->outputs['recorder_count']);
        $this->assertContains('RECORDER_BANDWIDTH', $this->codes($bandwidth->warnings));

        $bays = $this->video([$this->camera(8)], ['storageMarginPct' => 0.0, 'recorderDiskBays' => 1]);
        $this->assertSame(3, $bays->outputs['recorder_count']);
        $this->assertSame(3, $bays->outputs['disk_count']);

        $mirror = $this->video([$this->camera(8)], ['recorderDiskBays' => 1, 'mirrored' => true]);
        $this->assertSame('invalid', $mirror->status);
        $this->assertContains('DISK_TOO_LARGE', $this->codes($this->video([$this->camera(1)], ['diskSizeTb' => 12.0, 'recorderMaxDiskTb' => 8.0])->errors));
    }

    public function test_poe_budget_limits_the_cameras_per_switch(): void
    {
        // 12,95 W à la caméra = 15,4 W au switch ; 60 W sans réserve alimentent 3 caméras.
        $r = $this->video([$this->camera(8, watts: 12.95)], ['switchPoePorts' => 8, 'switchPoeBudgetW' => 60.0, 'powerReservePct' => 0.0]);
        $this->assertSame(3, $r->outputs['switch_count']);
        $this->assertSame('PoE (802.3af)', $r->outputs['poe_class']);
        $this->assertSame(123.2, $r->outputs['camera_source_power_w']);
        $this->assertContains('POE_BUDGET_LIMIT', $this->codes($r->warnings));

        $this->assertSame('PoE+ (802.3at)', $this->video([$this->camera(1, watts: 13)])->outputs['poe_class']);
        $this->assertContains('POE_POWER_EXCEEDED', $this->codes($this->video([$this->camera(1, watts: 90)])->errors));
        $this->assertContains('LINK_TOO_LONG', $this->codes($this->video([$this->camera(1, max: 91)])->warnings));
        $this->assertNotContains('LINK_TOO_LONG', $this->codes($this->video([$this->camera(1, max: 90)])->warnings));
    }

    public function test_unknown_power_is_reported_and_never_invented(): void
    {
        $r = $this->video([$this->camera(4, watts: null)]);

        $this->assertContains('CAMERA_POWER_UNKNOWN', $this->codes($r->missingData));
        $this->assertNull($r->outputs['camera_source_power_w']);
        $this->assertSame([], $r->outputs['loads']);
        $this->assertGreaterThan(0, $r->outputs['required_storage_tb']);
        $this->assertSame([], $this->video([$this->camera(0)])->outputs);
    }

    public function test_analog_cameras_use_12_v_supplies_and_no_switch(): void
    {
        // 8 × 6 W = 48 W, soit 4 A, 4,8 A avec 20 % de réserve : une alimentation de 5 A.
        $r = $this->video([$this->camera(8)], ['technology' => 'analog']);
        $q = $this->quantities($r);
        $this->assertEquals(1, $q['power_supply']);
        $this->assertArrayNotHasKey('switch', $q);
        $this->assertSame(0, $r->outputs['switch_count']);
    }

    /** @return array<string, mixed> */
    private function device(string $name, int $quantity, int $points, ?float $standby, ?float $alarm = null): array
    {
        return ['name' => $name, 'quantity' => $quantity, 'points' => $points, 'standby_ma' => $standby, 'alarm_ma' => $alarm, 'avg_cable_m' => 20.0, 'equipment_item_id' => null];
    }

    public function test_fire_battery_matches_the_hand_calculation(): void
    {
        // Repos : 200 + 20 × 1 = 220 mA ; alarme : 400 + 20 + 4 × 50 = 620 mA.
        // (0,22 × 24 + 0,62 × 0,5) × 1,25 = 6,99 Ah ; 24 V = 2 batteries en série.
        $r = (new SecuritySystemEngine)->calculate(new SecuritySystemInput(
            system: 'fire_detection',
            devices: [$this->device('Détecteur', 20, 1, 1.0), $this->device('Sirène', 4, 0, 0.0, 50.0)],
            panelCapacity: 127, panelStandbyMa: 200.0, panelAlarmMa: 400.0,
            supplyVoltageV: 24, standbyHours: 24.0, alarmMinutes: 30.0, batteryUnitAh: 7.0,
        ));

        $this->assertSame(0.22, $r->outputs['standby_current_a']);
        $this->assertSame(0.62, $r->outputs['alarm_current_a']);
        $this->assertSame(6.99, $r->outputs['battery_ah_per_panel']);
        $this->assertSame(2, $r->outputs['battery_count']);
        $this->assertSame(1, $r->outputs['panel_count']);
        $this->assertSame(6.6, $r->outputs['total_power_w']);
        $this->assertSame(528.0, $r->outputs['cable_m']);
        $this->assertContains('FIRE_DESIGN', $this->codes($r->warnings));
    }

    public function test_panels_and_missing_currents(): void
    {
        $run = fn (array $o): EngineResult => (new SecuritySystemEngine)->calculate(new SecuritySystemInput(...['system' => 'access_control', 'devices' => [$this->device('Serrure', 9, 1, 100.0)], ...$o]));

        $r = $run(['panelCapacity' => 4, 'panelStandbyMa' => 100.0, 'standbyHours' => 0.0]);
        $this->assertSame(3, $r->outputs['panel_count']);
        $this->assertSame(0.0, $r->outputs['battery_ah_per_panel']);
        $this->assertSame(0, $r->outputs['battery_count']);
        $this->assertArrayNotHasKey('battery', $this->quantities($r));
        $this->assertContains('EMERGENCY_EXIT', $this->codes($r->warnings));

        $unknown = $run([]);
        $this->assertContains('CURRENT_UNKNOWN', $this->codes($unknown->missingData));
        $this->assertNull($unknown->outputs['total_power_w']);
        $this->assertSame([], $unknown->outputs['loads']);
        $this->assertEquals(9, $this->quantities($unknown)['device_0']);
        $this->assertSame([], $run(['devices' => [$this->device('Serrure', 0, 1, null)]])->outputs);
    }
}
