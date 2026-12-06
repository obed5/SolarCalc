<?php

declare(strict_types=1);

namespace App\Engine\Electrical;

/**
 * Reference tables derived from IEC 60364-5-52 (30°C ambient air, 20°C ground).
 * Intended as engineering sizing reference; final cable selection must be verified
 * against the cable manufacturer's datasheet and local regulations.
 */
final class IecCableTables
{
    /** @var array<int, float> Standard metric cross-sections in mm² */
    public const STANDARD_SECTIONS_MM2 = [
        1.5, 2.5, 4.0, 6.0, 10.0, 16.0, 25.0, 35.0, 50.0, 70.0, 95.0, 120.0, 150.0, 185.0, 240.0, 300.0,
    ];

    /** @var array<int, int> Standard IEC circuit breaker nominal ratings In (A) */
    public const STANDARD_BREAKERS_A = [
        6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
    ];

    /**
     * Base ampacity Iz0 (A) for Copper, XLPE (90°C), 3 loaded conductors (method C baseline).
     * Key: section mm² string => ampacity A.
     *
     * @var array<string, float>
     */
    private const CU_XLPE_C_BASE = [
        '1.5' => 23.0,
        '2.5' => 31.0,
        '4' => 42.0,
        '6' => 54.0,
        '10' => 75.0,
        '16' => 100.0,
        '25' => 127.0,
        '35' => 158.0,
        '50' => 192.0,
        '70' => 246.0,
        '95' => 298.0,
        '120' => 346.0,
        '150' => 399.0,
        '185' => 456.0,
        '240' => 538.0,
        '300' => 621.0,
    ];

    /**
     * Resistivity at operating temperature (Ω·mm²/m).
     */
    public static function resistivity(string $material, string $insulation): float
    {
        $isAl = strtoupper($material) === 'AL';
        $isXlpe = strtoupper($insulation) === 'XLPE';

        return match (true) {
            ! $isAl && ! $isXlpe => 0.0217, // Cu 70°C (PVC)
            ! $isAl && $isXlpe => 0.0225,   // Cu 90°C (XLPE)
            $isAl && ! $isXlpe => 0.0355,   // Al 70°C (PVC)
            default => 0.0368,              // Al 90°C (XLPE)
        };
    }

    /**
     * Cold resistivity at 20°C for conservative maximum short-circuit impedance (Ω·mm²/m).
     */
    public static function resistivityCold20C(string $material): float
    {
        return strtoupper($material) === 'AL' ? 0.0283 : 0.0175;
    }

    /**
     * Base ampacity Iz0 (A) adjusted for material, insulation, method of installation and loaded cores.
     */
    public static function baseAmpacity(
        float $sectionMm2,
        string $material,
        string $insulation,
        string $installationMethod,
        bool $isTwoLoadedCores
    ): float {
        $key = (string) (floor($sectionMm2) == $sectionMm2 ? (int) $sectionMm2 : $sectionMm2);
        $base = self::CU_XLPE_C_BASE[$key] ?? 0.0;

        // Material factor (Al ≈ 0.78 * Cu)
        $matFactor = strtoupper($material) === 'AL' ? 0.78 : 1.0;

        // Insulation factor (PVC 70°C ≈ 0.82 * XLPE 90°C)
        $insFactor = strtoupper($insulation) === 'PVC' ? 0.82 : 1.0;

        // Installation method factor relative to Method C
        $methodFactor = match (strtoupper($installationMethod)) {
            'B1' => 0.83,
            'B2' => 0.78,
            'C' => 1.00,
            'E' => 1.05,
            'D' => 0.92,
            default => 0.85,
        };

        // 2 loaded conductors (DC or single-phase AC) carry ~10% more current than 3 loaded cores
        $coresFactor = $isTwoLoadedCores ? 1.10 : 1.00;

        return $base * $matFactor * $insFactor * $methodFactor * $coresFactor;
    }

    /**
     * Ambient temperature correction factor kT (IEC 60364-5-52 Table B.52.14).
     */
    public static function temperatureFactor(float $ambientTempC, string $insulation): float
    {
        $maxTemp = strtoupper($insulation) === 'XLPE' ? 90.0 : 70.0;
        $refTemp = 30.0;

        if ($ambientTempC >= $maxTemp - 5.0) {
            return 0.0;
        }

        $k = sqrt(($maxTemp - $ambientTempC) / ($maxTemp - $refTemp));

        // Return full floating-point precision (avoid premature intermediate rounding)
        return min(1.22, max(0.30, $k));
    }

    /**
     * Grouping correction factor kg (IEC 60364-5-52 Table B.52.17).
     */
    public static function groupingFactor(int $circuitsCount): float
    {
        return match (true) {
            $circuitsCount <= 1 => 1.00,
            $circuitsCount === 2 => 0.80,
            $circuitsCount === 3 => 0.70,
            $circuitsCount === 4 => 0.65,
            $circuitsCount === 5 => 0.60,
            $circuitsCount === 6 => 0.57,
            $circuitsCount <= 9 => 0.50,
            default => 0.45,
        };
    }

    public static function nextStandardBreaker(float $designCurrentA): ?int
    {
        foreach (self::STANDARD_BREAKERS_A as $rating) {
            if ($rating >= $designCurrentA) {
                return $rating;
            }
        }

        return null;
    }
}
