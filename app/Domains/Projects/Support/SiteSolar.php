<?php

declare(strict_types=1);

namespace App\Domains\Projects\Support;

use App\Domains\Projects\Models\Project;

/**
 * Ensoleillement d'un site : la moyenne annuelle et les 12 valeurs mensuelles servent à la production
 * sur l'année, le mois le plus faible au dimensionnement.
 */
final class SiteSolar
{
    private const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    private const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

    private const TOLERANCE = 0.05;

    /** @return array<string, mixed> règles de validation des 12 valeurs (janvier à décembre) */
    public static function monthlyRules(string $field): array
    {
        return [
            $field => ['nullable', 'array', 'list', 'size:12'],
            "{$field}.*" => ['required', 'numeric', 'between:0.5,10'],
        ];
    }

    /** @param array<int, float|int|string> $monthly */
    public static function annualMean(array $monthly): float
    {
        $sum = 0.0;
        foreach (array_values($monthly) as $i => $hsp) {
            $sum += (float) $hsp * self::DAYS[$i];
        }

        return $sum / 365;
    }

    /** Les valeurs mensuelles ne valent que pour la moyenne annuelle dont elles proviennent. */
    public static function matchesAnnual(?array $monthly, ?float $annual): bool
    {
        return $monthly !== null && count($monthly) === 12 && $annual !== null
            && abs(self::annualMean($monthly) - $annual) <= self::TOLERANCE;
    }

    /**
     * Valeurs mensuelles à utiliser avec une HSP de calcul, ou null si cette HSP a été saisie autrement
     * (ni le mois le plus faible, ni la moyenne annuelle).
     *
     * @param  array<int, float|int|string>|null  $monthly
     * @return array<int, float>|null
     */
    public static function monthlyFor(?float $hsp, ?array $monthly): ?array
    {
        if ($hsp === null || $monthly === null || count($monthly) !== 12) {
            return null;
        }
        if (abs((float) min($monthly) - $hsp) > 0.02 && ! self::matchesAnnual($monthly, $hsp)) {
            return null;
        }

        return array_map(floatval(...), array_values($monthly));
    }

    /**
     * Champs du projet à partir du dimensionnement rapide, qui saisit la HSP du mois le plus faible.
     *
     * @param  array<int, float|int|string>|null  $monthly
     * @return array{site_hsp_annual: float, site_hsp_monthly_json: array<int, float>|null, solar_data_source: string}
     */
    public static function fromWorstMonth(float $hsp, ?array $monthly, string $source): array
    {
        // HSP retouchée à la main : les valeurs mensuelles de la ville ne la décrivent plus.
        if ($monthly === null || count($monthly) !== 12 || abs((float) min($monthly) - $hsp) > 0.02) {
            return ['site_hsp_annual' => $hsp, 'site_hsp_monthly_json' => null, 'solar_data_source' => $source];
        }

        return [
            'site_hsp_annual' => self::down(self::annualMean($monthly)),
            'site_hsp_monthly_json' => array_map(floatval(...), array_values($monthly)),
            'solar_data_source' => self::baseSource($source).', moyenne annuelle',
        ];
    }

    /**
     * HSP de dimensionnement : mois le plus faible s'il est connu, sinon la valeur du projet.
     *
     * @return array{hsp: ?float, source: ?string}
     */
    public static function forSizing(Project $project): array
    {
        $annual = $project->site_hsp_annual ? (float) $project->site_hsp_annual : null;
        $monthly = $project->site_hsp_monthly_json;
        if (! self::matchesAnnual($monthly, $annual)) {
            return ['hsp' => $annual, 'source' => $project->solar_data_source];
        }
        $worst = min($monthly);

        return [
            'hsp' => self::down((float) $worst),
            'source' => self::baseSource((string) $project->solar_data_source)
                .', mois le plus faible ('.self::MONTHS[array_search($worst, $monthly, true)].')',
        ];
    }

    private static function baseSource(string $source): string
    {
        return (string) preg_replace('/, (moyenne annuelle|mois le plus faible \([^)]*\))$/u', '', $source);
    }

    /** Arrondi au centième inférieur, comme dans les formulaires. */
    private static function down(float $hsp): float
    {
        return floor(($hsp + 0.0005) * 100) / 100;
    }
}
