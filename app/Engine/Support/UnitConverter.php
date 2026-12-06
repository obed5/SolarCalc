<?php

declare(strict_types=1);

namespace App\Engine\Support;

use InvalidArgumentException;

/**
 * Pure SI and electrical engineering unit converter.
 * Performs full-precision conversions without premature rounding.
 */
final class UnitConverter
{
    /** @var array<string, array{dimension: string, factor_to_base: float}> */
    private const LINEAR_UNITS = [
        // Power (base: W)
        'mW' => ['dimension' => 'power', 'factor_to_base' => 1e-3],
        'W' => ['dimension' => 'power', 'factor_to_base' => 1.0],
        'Wc' => ['dimension' => 'power', 'factor_to_base' => 1.0],
        'kW' => ['dimension' => 'power', 'factor_to_base' => 1e3],
        'kWc' => ['dimension' => 'power', 'factor_to_base' => 1e3],
        'MW' => ['dimension' => 'power', 'factor_to_base' => 1e6],
        'VA' => ['dimension' => 'apparent_power', 'factor_to_base' => 1.0],
        'kVA' => ['dimension' => 'apparent_power', 'factor_to_base' => 1e3],
        'var' => ['dimension' => 'reactive_power', 'factor_to_base' => 1.0],
        'kvar' => ['dimension' => 'reactive_power', 'factor_to_base' => 1e3],
        // Energy (base: Wh)
        'Wh' => ['dimension' => 'energy', 'factor_to_base' => 1.0],
        'kWh' => ['dimension' => 'energy', 'factor_to_base' => 1e3],
        'MWh' => ['dimension' => 'energy', 'factor_to_base' => 1e6],
        'J' => ['dimension' => 'energy', 'factor_to_base' => 1.0 / 3600.0],
        'kJ' => ['dimension' => 'energy', 'factor_to_base' => 1000.0 / 3600.0],
        'MJ' => ['dimension' => 'energy', 'factor_to_base' => 1e6 / 3600.0],
        // Voltage (base: V)
        'mV' => ['dimension' => 'voltage', 'factor_to_base' => 1e-3],
        'V' => ['dimension' => 'voltage', 'factor_to_base' => 1.0],
        'kV' => ['dimension' => 'voltage', 'factor_to_base' => 1e3],
        // Current (base: A)
        'mA' => ['dimension' => 'current', 'factor_to_base' => 1e-3],
        'A' => ['dimension' => 'current', 'factor_to_base' => 1.0],
        'kA' => ['dimension' => 'current', 'factor_to_base' => 1e3],
        // Resistance (base: Ohm)
        'mOhm' => ['dimension' => 'resistance', 'factor_to_base' => 1e-3],
        'Ohm' => ['dimension' => 'resistance', 'factor_to_base' => 1.0],
        'Ω' => ['dimension' => 'resistance', 'factor_to_base' => 1.0],
        'kOhm' => ['dimension' => 'resistance', 'factor_to_base' => 1e3],
        'kΩ' => ['dimension' => 'resistance', 'factor_to_base' => 1e3],
        // Length (base: m)
        'mm' => ['dimension' => 'length', 'factor_to_base' => 1e-3],
        'cm' => ['dimension' => 'length', 'factor_to_base' => 1e-2],
        'm' => ['dimension' => 'length', 'factor_to_base' => 1.0],
        'km' => ['dimension' => 'length', 'factor_to_base' => 1e3],
        // Area / Cross-section (base: m²)
        'mm2' => ['dimension' => 'area', 'factor_to_base' => 1e-6],
        'mm²' => ['dimension' => 'area', 'factor_to_base' => 1e-6],
        'cm2' => ['dimension' => 'area', 'factor_to_base' => 1e-4],
        'm2' => ['dimension' => 'area', 'factor_to_base' => 1.0],
        'm²' => ['dimension' => 'area', 'factor_to_base' => 1.0],
        // Time (base: h)
        's' => ['dimension' => 'time', 'factor_to_base' => 1.0 / 3600.0],
        'min' => ['dimension' => 'time', 'factor_to_base' => 1.0 / 60.0],
        'h' => ['dimension' => 'time', 'factor_to_base' => 1.0],
        'd' => ['dimension' => 'time', 'factor_to_base' => 24.0],
    ];

    public static function convert(float $value, string $fromUnit, string $toUnit): float
    {
        if ($fromUnit === $toUnit) {
            return $value;
        }

        if (in_array($fromUnit, ['C', '°C', 'K', 'F', '°F'], true) && in_array($toUnit, ['C', '°C', 'K', 'F', '°F'], true)) {
            return self::convertTemperature($value, $fromUnit, $toUnit);
        }

        if (! isset(self::LINEAR_UNITS[$fromUnit])) {
            throw new InvalidArgumentException("Unité source inconnue : {$fromUnit}");
        }
        if (! isset(self::LINEAR_UNITS[$toUnit])) {
            throw new InvalidArgumentException("Unité cible inconnue : {$toUnit}");
        }

        $from = self::LINEAR_UNITS[$fromUnit];
        $to = self::LINEAR_UNITS[$toUnit];

        if ($from['dimension'] !== $to['dimension']) {
            throw new InvalidArgumentException(
                "Conversion impossible entre dimensions incompatibles : {$fromUnit} ({$from['dimension']}) -> {$toUnit} ({$to['dimension']})."
            );
        }

        return ($value * $from['factor_to_base']) / $to['factor_to_base'];
    }

    private static function convertTemperature(float $value, string $from, string $to): float
    {
        $c = match ($from) {
            'C', '°C' => $value,
            'K' => $value - 273.15,
            'F', '°F' => ($value - 32.0) * 5.0 / 9.0,
            default => throw new InvalidArgumentException("Unité de température inconnue : {$from}"),
        };

        return match ($to) {
            'C', '°C' => $c,
            'K' => $c + 273.15,
            'F', '°F' => ($c * 9.0 / 5.0) + 32.0,
            default => throw new InvalidArgumentException("Unité de température inconnue : {$to}"),
        };
    }

    /** @return array<int, string> */
    public static function supportedUnits(): array
    {
        return array_merge(array_keys(self::LINEAR_UNITS), ['°C', 'K', '°F']);
    }
}
