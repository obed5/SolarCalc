<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Energy\DTO\ApplianceInput;
use App\Engine\Energy\DTO\EnergyBalanceInput;
use App\Engine\Energy\EnergyBalanceEngine;
use App\Engine\Support\EngineVersion;
use PHPUnit\Framework\TestCase;

class EnergyBalanceEngineTest extends TestCase
{
    public function test_it_reports_missing_data_when_no_appliances_provided(): void
    {
        $engine = new EnergyBalanceEngine();
        $result = $engine->calculate(new EnergyBalanceInput([]));

        $this->assertSame('incomplete', $result->status);
        $this->assertNotEmpty($result->missingData);
        $this->assertSame('NO_APPLIANCES', $result->missingData[0]['code']);
    }

    public function test_it_computes_exact_energy_balance_and_preserves_24h_energy_sum(): void
    {
        $engine = new EnergyBalanceEngine();
        $nightLightingProfile = array_fill(0, 24, 0.0);
        foreach ([18, 19, 20, 21, 22, 23] as $h) {
            $nightLightingProfile[$h] = 1.0;
        }

        $result = $engine->calculate(new EnergyBalanceInput([
            new ApplianceInput(
                name: 'Éclairage LED',
                category: 'lighting',
                loadType: 'AC',
                ratedPowerW: 20.0,
                powerFactor: 0.95,
                startupFactor: 1.0,
                quantity: 10,
                dailyHours: 6.0,
                utilizationFactor: 1.0,
                simultaneityFactor: 0.8,
                priority: 'critical',
                hourlyProfile: $nightLightingProfile,
            ),
            new ApplianceInput(
                name: 'Pompe surpresseur',
                category: 'motor',
                loadType: 'AC',
                ratedPowerW: 1000.0,
                powerFactor: 0.80,
                startupFactor: 3.0,
                quantity: 1,
                dailyHours: 2.0,
                utilizationFactor: 1.0,
                simultaneityFactor: 1.0,
                priority: 'normal',
                hourlyProfile: null,
            ),
        ]));

        // Installed: 20*10 + 1000 = 1200 W
        $this->assertEqualsWithDelta(1200.0, $result->outputs['installed_power_w'], 0.01);
        // Active demand: 200*0.8 + 1000*1.0 = 1160 W
        $this->assertEqualsWithDelta(1160.0, $result->outputs['active_demand_power_w'], 0.01);
        // Peak startup: 1160 + 1000*(3-1) = 3160 W
        $this->assertEqualsWithDelta(3160.0, $result->outputs['peak_startup_power_w'], 0.01);
        // Daily energy: (200*6) + (1000*2) = 3200 Wh
        $this->assertEqualsWithDelta(3200.0, $result->outputs['daily_energy_wh'], 0.01);
        $this->assertEqualsWithDelta(3.2, $result->outputs['daily_energy_kwh'], 0.001);
        // Sum of 24h profile must equal daily_energy_wh
        $this->assertEqualsWithDelta(3200.0, array_sum($result->outputs['hourly_profile_w']), 0.5);
        $this->assertSame(EngineVersion::CURRENT, $result->engineVersion);
        $this->assertCount(2, $result->outputs['category_breakdown']);
        $this->assertNotEmpty($result->formulas);
    }

    public function test_it_weights_weekly_usage_days_and_computes_nominal_current(): void
    {
        $engine = new EnergyBalanceEngine();
        $result = $engine->calculate(new EnergyBalanceInput([
            new ApplianceInput(
                name: 'Poste bureautique',
                category: 'it_office',
                loadType: 'AC',
                ratedPowerW: 460.0,
                powerFactor: 1.0,
                startupFactor: 1.0,
                quantity: 1,
                dailyHours: 7.0,
                voltageV: 230.0,
                usageDaysPerWeek: 5,
            ),
        ]));

        // Active day = 460 * 7 = 3220 Wh ; Weekly avg = 3220 * 5/7 = 2300 Wh
        $this->assertEqualsWithDelta(3220.0, $result->outputs['active_day_energy_wh'], 0.01);
        $this->assertEqualsWithDelta(2300.0, $result->outputs['daily_energy_wh'], 0.01);
        $this->assertEqualsWithDelta(2.0, $result->outputs['breakdown'][0]['nominal_current_a'], 0.01);
    }
}
