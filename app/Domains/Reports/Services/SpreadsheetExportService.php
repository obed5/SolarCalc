<?php

declare(strict_types=1);

namespace App\Domains\Reports\Services;

use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\SolarSizing\Models\CalculationRun;

/**
 * Generates native multi-worksheet Excel SpreadsheetML (.xls) files compatible with
 * Microsoft Excel and LibreOffice Calc without requiring heavy external spreadsheet libraries.
 */
class SpreadsheetExportService
{
    public function exportProjectExcelXml(Project $project): string
    {
        $project->load(['client', 'normProfile', 'buildings.appliances', 'buildings.electricalCircuits', 'variants']);

        $sheets = [];

        // Sheet 1: Project Summary
        $summaryRows = [
            ['Champ', 'Valeur'],
            ['Référence', $project->reference],
            ['Nom du projet', $project->name],
            ['Client', $project->client?->name ?? '—'],
            ['Statut', $project->status],
            ['Pays / Ville', trim(($project->city ? $project->city.', ' : '').$project->country)],
            ['HSP annuelle (h/j)', $project->site_hsp_annual ?? '—'],
            ['Source irradiance', $project->solar_data_source ?? '—'],
            ['Référentiel normatif', $project->normProfile?->standard_reference ?? 'IEC'],
            ['Date export', now()->format('d/m/Y H:i')],
        ];
        $sheets['Synthèse Projet'] = $summaryRows;

        // Sheet 2: Appliances & Energy
        $appRows = [
            ['Bâtiment', 'Appareil', 'Catégorie', 'Type', 'Puissance (W)', 'Tension (V)', 'Qté', 'Heures/j', 'Jours/sem', 'cos φ', 'Priorité'],
        ];
        foreach ($project->buildings as $bld) {
            foreach ($bld->appliances as $a) {
                $appRows[] = [
                    $bld->code,
                    $a->name,
                    $a->category,
                    $a->load_type,
                    (float) $a->rated_power_w,
                    $a->voltage_v !== null ? (float) $a->voltage_v : '',
                    (int) $a->quantity,
                    (float) $a->daily_hours,
                    (int) ($a->usage_days_per_week ?? 7),
                    (float) $a->power_factor,
                    $a->priority,
                ];
            }
        }
        $sheets['Besoins Énergie'] = $appRows;

        // Sheet 3: Latest Calculation Runs Summary
        $calcRows = [
            ['Bâtiment', 'Module', 'Version', 'Statut', 'Moteur', 'Indicateurs clés', 'Date'],
        ];
        $runs = CalculationRun::where('project_id', $project->id)
            ->where('is_current', true)
            ->orderBy('building_id')
            ->orderBy('module_type')
            ->get();
        $bMap = $project->buildings->keyBy('id');
        foreach ($runs as $r) {
            $metricsStr = collect($r->summary_metrics_json ?? [])
                ->map(static fn ($v, $k): string => "{$k}: ".(is_bool($v) ? ($v ? 'OUI' : 'NON') : (string) $v))
                ->implode(' | ');
            $calcRows[] = [
                $bMap->get($r->building_id)?->code ?? (string) $r->building_id,
                $r->module_type,
                'v'.$r->version_number,
                $r->status,
                $r->engine_version,
                $metricsStr,
                $r->created_at?->format('d/m/Y H:i') ?? '',
            ];
        }
        $sheets['Résultats Calculs'] = $calcRows;

        // Sheet 4: Electrical Circuits
        $circRows = [
            ['Bâtiment', 'Code', 'Circuit', 'Type', 'Phase', 'Tension (V)', 'Puissance (W)', 'Longueur (m)', 'Ib (A)', 'Section (mm²)', 'ΔU (%)', 'Icc (kA)'],
        ];
        foreach ($project->buildings as $bld) {
            foreach ($bld->electricalCircuits as $c) {
                $circRows[] = [
                    $bld->code,
                    $c->code,
                    $c->name,
                    $c->circuit_type,
                    $c->phase_assignment,
                    (float) $c->voltage_v,
                    (float) $c->power_w,
                    (float) $c->length_m,
                    $c->calculated_current_a !== null ? (float) $c->calculated_current_a : '',
                    $c->calculated_section_mm2 !== null ? (float) $c->calculated_section_mm2 : '',
                    $c->calculated_vdrop_pct !== null ? (float) $c->calculated_vdrop_pct : '',
                    $c->calculated_icc_ka !== null ? (float) $c->calculated_icc_ka : '',
                ];
            }
        }
        $sheets['Circuits IEC'] = $circRows;

        return $this->buildWorkbookXml($sheets);
    }

    public function exportQuotationExcelXml(Quotation $quotation): string
    {
        $quotation->load(['project', 'client', 'items']);

        $rows = [
            ['Référence Devis', $quotation->reference, 'Client', $quotation->client?->name ?? '—', 'Taux USD/CDF', (float) $quotation->exchange_rate_usd_cdf],
            ['Projet', $quotation->project?->reference.' — '.$quotation->project?->name, 'Statut', $quotation->status, 'Date', now()->format('d/m/Y')],
            [],
            ['Catégorie', 'Désignation', 'Unité', 'Quantité', 'P.U. (USD)', 'Total ligne (USD)'],
        ];

        foreach ($quotation->items as $it) {
            $rows[] = [
                $it->category,
                $it->description,
                $it->unit,
                (float) $it->quantity,
                (float) $it->unit_price_usd,
                (float) $it->line_total_usd,
            ];
        }

        $rows[] = [];
        $rows[] = ['', 'Sous-total matériel', '', '', '', (float) $quotation->subtotal_equipment_usd];
        $rows[] = ['', "Main-d'œuvre", '', '', '', (float) $quotation->labor_cost_usd];
        $rows[] = ['', 'Transport / Logistique', '', '', '', (float) $quotation->transport_cost_usd];
        $rows[] = ['', 'Total HT (USD)', '', '', '', (float) $quotation->total_ht_usd];
        $rows[] = ['', "TVA ({$quotation->tax_pct}%)", '', '', '', (float) $quotation->tax_amount_usd];
        $rows[] = ['', 'TOTAL TTC (USD)', '', '', '', (float) $quotation->total_ttc_usd];
        $rows[] = ['', 'TOTAL TTC (CDF)', '', '', '', (float) $quotation->total_ttc_cdf];

        return $this->buildWorkbookXml(['Devis '.$quotation->reference => $rows]);
    }

    /** @param array<string, array<int, array<int, scalar|null>>> $sheets */
    private function buildWorkbookXml(array $sheets): string
    {
        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
        $xml .= "<?mso-application progid=\"Excel.Sheet\"?>\n";
        $xml .= '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'."\n";
        $xml .= '<Styles><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#ECEAE2" ss:Pattern="Solid"/></Style></Styles>'."\n";

        foreach ($sheets as $name => $rows) {
            $safeName = htmlspecialchars(mb_substr(preg_replace('/[\\\\\/\?\*\[\]:]/', '-', $name) ?: 'Feuille', 0, 31), ENT_XML1);
            $xml .= "<Worksheet ss:Name=\"{$safeName}\"><Table>\n";
            foreach ($rows as $rowIdx => $row) {
                $xml .= '<Row>';
                foreach ($row as $cell) {
                    $styleAttr = $rowIdx === 0 ? ' ss:StyleID="Header"' : '';
                    if (is_int($cell) || is_float($cell)) {
                        $xml .= "<Cell{$styleAttr}><Data ss:Type=\"Number\">{$cell}</Data></Cell>";
                    } else {
                        $val = htmlspecialchars((string) ($cell ?? ''), ENT_XML1);
                        $xml .= "<Cell{$styleAttr}><Data ss:Type=\"String\">{$val}</Data></Cell>";
                    }
                }
                $xml .= "</Row>\n";
            }
            $xml .= "</Table></Worksheet>\n";
        }

        $xml .= '</Workbook>';

        return $xml;
    }
}
