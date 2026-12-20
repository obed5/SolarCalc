<?php

declare(strict_types=1);

namespace App\Domains\Reports\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Reports\Models\Report;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Engine\Support\EngineVersion;
use App\Models\User;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ReportService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /**
     * @param  array<int, string>  $sections
     */
    public function generateProjectPdf(
        Project $project,
        User $actor,
        string $reportType = 'full_study',
        array $sections = ['energy', 'solar', 'compatibility', 'simulation', 'electrical', 'diagrams', 'quotation', 'warnings'],
        ?Building $building = null,
        ?Quotation $quotation = null,
    ): Report {
        $project->load(['client', 'normProfile', 'organization']);
        $buildings = $building ? collect([$building]) : $project->buildings()->orderBy('code')->get();

        $sourceRunIds = [];
        $allIssues = ['errors' => [], 'missing' => [], 'warnings' => [], 'assumptions' => []];
        $buildingsHtml = '';

        foreach ($buildings as $bld) {
            $runs = CalculationRun::where('building_id', $bld->id)
                ->where('is_current', true)
                ->get()
                ->keyBy('module_type');

            foreach ($runs as $mod => $run) {
                $sourceRunIds["{$bld->code}:{$mod}"] = $run->id;
                foreach ($run->errors_json as $i) {
                    $allIssues['errors'][] = "[{$bld->code} / {$mod}] {$i['message']}";
                }
                foreach ($run->missing_data_json as $i) {
                    $allIssues['missing'][] = "[{$bld->code} / {$mod}] {$i['message']}";
                }
                foreach ($run->warnings_json as $i) {
                    $allIssues['warnings'][] = "[{$bld->code} / {$mod}] {$i['message']}";
                }
                foreach ($run->assumptions_json as $i) {
                    $allIssues['assumptions'][] = "[{$bld->code} / {$mod}] {$i['message']}";
                }
            }

            $buildingsHtml .= $this->renderBuildingSection($bld, $runs, $sections);
        }

        $quotationHtml = '';
        if (in_array('quotation', $sections, true)) {
            $q = $quotation ?? Quotation::where('project_id', $project->id)->latest('updated_at')->with('items')->first();
            if ($q) {
                $quotationHtml = $this->renderQuotationSection($q);
            }
        }

        $issuesHtml = in_array('warnings', $sections, true)
            ? $this->renderIssuesSection($allIssues)
            : '';

        $html = $this->wrapDocumentHtml($project, $reportType, $buildingsHtml, $quotationHtml, $issuesHtml);

        $options = new Options();
        $options->set('isRemoteEnabled', false);
        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();
        $pdfBinary = $dompdf->output();

        return DB::transaction(function () use ($project, $actor, $reportType, $sections, $building, $quotation, $sourceRunIds, $pdfBinary): Report {
            $fileName = sprintf(
                'reports/%d/%s_%s_%s.pdf',
                $project->organization_id,
                $project->reference,
                $reportType,
                now()->format('Ymd_His')
            );
            Storage::disk('local')->put($fileName, $pdfBinary);

            $report = Report::create([
                'organization_id' => $project->organization_id,
                'project_id' => $project->id,
                'building_id' => $building?->id,
                'quotation_id' => $quotation?->id,
                'report_type' => $reportType,
                'included_sections_json' => $sections,
                'source_run_ids_json' => $sourceRunIds,
                'file_path' => $fileName,
                'file_size_bytes' => strlen($pdfBinary),
                'engine_version' => EngineVersion::CURRENT,
                'generated_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->activityLogger->log(
                action: 'report.generated',
                description: "Rapport PDF ({$reportType}) généré pour {$project->reference}",
                subject: $report,
                actor: $actor,
                organizationId: $project->organization_id,
            );

            return $report;
        });
    }

    /**
     * @param  \Illuminate\Support\Collection<string, CalculationRun>  $runs
     * @param  array<int, string>  $sections
     */
    private function renderBuildingSection(Building $bld, $runs, array $sections): string
    {
        $title = e("{$bld->code} — {$bld->name}");
        $meta = e("{$bld->usage_type} · {$bld->system_type} · {$bld->phase_type} {$bld->nominal_voltage_v}V/{$bld->frequency_hz}Hz · Neutre {$bld->earthing_system}");
        $html = "<div class='section'><h2>Bâtiment : {$title}</h2><p class='muted'>{$meta}</p>";

        if (in_array('energy', $sections, true) && $runs->has('energy_balance')) {
            $o = $runs['energy_balance']->outputs_json;
            $html .= "<h3>Bilan énergétique (v{$runs['energy_balance']->version_number})</h3>
            <table><tr><th>Conso. jour</th><th>Conso. an</th><th>Puissance appelée</th><th>Pointe démarrage</th><th>Part nocturne</th></tr>
            <tr><td>".($o['daily_energy_kwh'] ?? '—')." kWh/j</td><td>".($o['annual_energy_kwh'] ?? '—')." kWh/an</td>
            <td>".($o['active_demand_power_w'] ?? '—')." W</td><td>".($o['peak_startup_power_w'] ?? '—')." W</td>
            <td>".($o['night_share_pct'] ?? '—')."%</td></tr></table>";
        }

        if (in_array('solar', $sections, true) && ($runs->has('pv_sizing') || $runs->has('battery_sizing') || $runs->has('charge_controller'))) {
            $pv = $runs->get('pv_sizing')?->outputs_json ?? [];
            $bat = $runs->get('battery_sizing')?->outputs_json ?? [];
            $ctrl = $runs->get('charge_controller')?->outputs_json ?? [];
            $html .= '<h3>Dimensionnement Photovoltaïque, Batteries &amp; Régulateur</h3><table>
                <tr><th>PV installé</th><th>Panneaux</th><th>PR</th><th>Prod. annuelle</th><th>Parc Batteries</th><th>Autonomie</th><th>Régulateur</th></tr>
                <tr><td>'.($pv['installed_pv_kwp'] ?? '—').' kWc</td><td>'.($pv['panel_count'] ?? '—').'</td><td>'.($pv['performance_ratio'] ?? '—').'</td>
                <td>'.($pv['estimated_annual_production_kwh'] ?? '—').' kWh/an</td>
                <td>'.($bat['installed_energy_kwh'] ?? '—').' kWh ('.($bat['installed_capacity_ah'] ?? '—').' Ah)</td>
                <td>'.($bat['actual_autonomy_days'] ?? '—').' j</td>
                <td>'.e((string) ($ctrl['controller_type'] ?? '—')).' '.($ctrl['required_charge_current_a'] ?? '').($ctrl ? ' A' : '').'</td></tr></table>';
        }

        if (in_array('compatibility', $sections, true) && $runs->has('compatibility')) {
            $c = $runs['compatibility']->outputs_json;
            $verdict = ! empty($c['is_compatible']) ? 'COMPATIBLE' : 'NON COMPATIBLE';
            $html .= "<h3>Compatibilité Strings / Onduleur / BMS (IEC 62548)</h3>
            <table><tr><th>Verdict</th><th>Voc froid</th><th>Vmpp chaud</th><th>Impp / MPPT</th><th>Ratio DC/AC</th></tr>
            <tr><td><strong>{$verdict}</strong></td><td>".($c['voc_cold_string_v'] ?? '—')." V</td><td>".($c['vmpp_hot_string_v'] ?? '—')." V</td>
            <td>".($c['impp_per_mppt_a'] ?? '—')." A</td><td>".($c['dc_ac_ratio'] ?? '—')."</td></tr></table>";
        }

        if (in_array('simulation', $sections, true) && $runs->has('hourly_simulation')) {
            $s = $runs['hourly_simulation']->outputs_json;
            $html .= "<h3>Simulation énergétique horaire (".e((string) ($s['horizon'] ?? '24h')).")</h3>
            <table><tr><th>Prod. PV</th><th>Charge</th><th>Autoconsommation</th><th>Autonomie</th><th>SOC min</th><th>ENS (déficit)</th></tr>
            <tr><td>".($s['total_pv_kwh'] ?? '—')." kWh</td><td>".($s['total_load_kwh'] ?? '—')." kWh</td>
            <td>".($s['self_consumption_pct'] ?? '—')."%</td><td>".($s['autonomy_rate_pct'] ?? '—')."%</td>
            <td>".($s['min_soc_observed_pct'] ?? '—')."%</td><td>".($s['ens_kwh'] ?? '—')." kWh</td></tr></table>";
        }

        if (in_array('electrical', $sections, true) && $runs->has('electrical_calc')) {
            $ec = $runs['electrical_calc']->outputs_json;
            $rows = '';
            foreach (($ec['circuits'] ?? []) as $cir) {
                $rows .= '<tr><td>'.e((string) ($cir['code'] ?? '')).'</td><td>'.e((string) ($cir['name'] ?? '')).'</td>
                    <td>'.($cir['design_current_a'] ?? '—').' A</td><td>'.($cir['recommended_section_mm2'] ?? '—').' mm²</td>
                    <td>'.($cir['voltage_drop_pct'] ?? '—').'%</td><td>'.($cir['icc_end_ka'] ?? '—').' kA</td>
                    <td>'.e((string) ($cir['protection_recommendation'] ?? '')).'</td></tr>';
            }
            $html .= "<h3>Note de calcul électrique (IEC 60364 / 60909)</h3>
            <table><tr><th>Code</th><th>Circuit</th><th>Ib</th><th>Section</th><th>ΔU%</th><th>Icc</th><th>Protection</th></tr>{$rows}</table>";
        }

        if (in_array('diagrams', $sections, true)) {
            $diagram = Diagram::where('building_id', $bld->id)->latest('updated_at')->first();
            $ver = $diagram?->versions()->first();
            if ($diagram && $ver && ! empty($ver->svg_snapshot)) {
                $safeSvg = preg_replace('/<script\b[^>]*>(.*?)<\/script>/is', '', $ver->svg_snapshot) ?? '';
                if ($diagram->underlay_file_path && Storage::disk('local')->exists($diagram->underlay_file_path)) {
                    $inline = 'data:'.($diagram->underlay_mime_type ?: 'image/png').';base64,'.base64_encode(Storage::disk('local')->get($diagram->underlay_file_path));
                    $safeSvg = preg_replace('/href="[^"]*\/underlay[^"]*"/', 'href="'.$inline.'"', $safeSvg) ?? $safeSvg;
                }
                $uri = 'data:image/svg+xml;base64,'.base64_encode($safeSvg);
                $dTitle = e($diagram->title);
                $html .= "<h3>Schéma / Plan : {$dTitle} (v{$ver->version_number})</h3><div class='diagram-box'><img src='{$uri}' /></div>";
            }
        }

        $formulaRows = '';
        foreach ($runs as $mod => $run) {
            foreach (($run->formulas_json ?? []) as $f) {
                $formulaRows .= '<tr><td><strong>'.e((string) ($f['name'] ?? $mod)).'</strong></td>'
                    .'<td><code>'.e((string) ($f['expression'] ?? '')).'</code></td>'
                    .'<td>'.e((string) ($f['standard_ref'] ?? '')).'</td>'
                    .'<td>'.e((string) ($f['limits'] ?? '')).'</td></tr>';
            }
        }
        if ($formulaRows !== '') {
            $html .= "<h3>Formules utilisées &amp; Limites de validité</h3>
            <table><tr><th>Grandeur / Modèle</th><th>Formule</th><th>Norme</th><th>Limites</th></tr>{$formulaRows}</table>";
        }

        return $html.'</div>';
    }

    private function renderQuotationSection(Quotation $q): string
    {
        $rows = '';
        foreach ($q->items as $it) {
            $rows .= '<tr><td>'.e($it->description).'</td><td>'.e($it->unit).'</td><td>'.$it->quantity.'</td><td>$'
                .number_format($it->unit_price_usd, 2).'</td><td>$'.number_format($it->line_total_usd, 2).'</td></tr>';
        }

        return "<div class='section'><h2>Nomenclature & Devis — ".e($q->reference)."</h2>
        <p class='muted'>Taux USD/CDF figé : 1 USD = ".number_format($q->exchange_rate_usd_cdf, 2)." CDF · Marge {$q->margin_pct}% · Remise {$q->discount_pct}% · TVA {$q->tax_pct}%</p>
        <table><tr><th>Désignation</th><th>Unité</th><th>Qté</th><th>P.U. (USD)</th><th>Total (USD)</th></tr>{$rows}</table>
        <table class='totals'>
            <tr><td>Main-d'œuvre : \$".number_format($q->labor_cost_usd, 2)." · Transport : \$".number_format($q->transport_cost_usd, 2)."</td><td><strong>Total HT :</strong> \$".number_format($q->total_ht_usd, 2)."</td></tr>
            <tr><td><strong>TVA ({$q->tax_pct}%) :</strong> \$".number_format($q->tax_amount_usd, 2)."</td><td><strong>TOTAL TTC : \$".number_format($q->total_ttc_usd, 2).' / '.number_format($q->total_ttc_cdf, 0, ',', ' ')." CDF</strong></td></tr>
        </table></div>";
    }

    /** @param array<string, array<int, string>> $issues */
    private function renderIssuesSection(array $issues): string
    {
        $html = "<div class='section'><h2>Synthèse des Erreurs, Données Manquantes, Avertissements & Hypothèses</h2>";
        $groups = [
            'errors' => 'Erreurs critiques',
            'missing' => 'Données manquantes',
            'warnings' => 'Avertissements',
            'assumptions' => 'Hypothèses retenues',
        ];

        foreach ($groups as $key => $label) {
            if (count($issues[$key]) > 0) {
                $html .= "<h3>{$label}</h3><ul>";
                foreach ($issues[$key] as $line) {
                    $html .= '<li>'.e($line).'</li>';
                }
                $html .= '</ul>';
            }
        }

        return $html.'</div>';
    }

    private function wrapDocumentHtml(
        Project $project,
        string $reportType,
        string $buildingsHtml,
        string $quotationHtml,
        string $issuesHtml
    ): string {
        $orgName = e($project->organization?->name ?? config('app.name'));
        $projTitle = e("{$project->reference} — {$project->name}");
        $clientName = e($project->client?->name ?? '—');
        $siteLoc = e(trim(($project->city ? $project->city.', ' : '').$project->country));
        $normRef = e(($project->normProfile?->standard_reference ?? 'IEC 60364 / IEC 62548').' (éd. '.($project->normProfile?->edition_version ?? '2024').')');
        $normLimits = e((string) ($project->normProfile?->limits_notes ?? ''));
        $safeReportType = e($reportType);
        $disclaimer = e((string) config('solarcalc.regulatory_disclaimer'));
        $dateStr = now()->format('d/m/Y H:i');
        $engineVer = EngineVersion::CURRENT;
        $appName = e((string) config('app.name'));

        return <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 9.5px; color: #13202E; line-height: 1.4; }
  .cover { border-top: 3px solid #A84E14; border-bottom: 1.5px solid #0B2E59; padding: 8px 0 10px; margin-bottom: 14px; }
  .brand { font-size: 10.5px; color: #0B2E59; font-weight: bold; text-transform: uppercase; }
  h1 { font-size: 16px; margin: 4px 0; color: #13202E; }
  h2 { font-size: 12.5px; color: #13202E; border-left: 3px solid #A84E14; padding-left: 6px; margin: 14px 0 6px; }
  h3 { font-size: 10px; color: #0B2E59; margin: 10px 0 4px; }
  .muted { color: #4C5A66; font-size: 8.5px; margin: 2px 0 6px; }
  .disclaimer { background: #FBEFD6; border: 1px solid #A84E14; padding: 7px 10px; font-size: 8.5px; color: #13202E; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  th, td { border: 1px solid #D8D1BF; padding: 4px 6px; text-align: left; font-size: 8.3px; }
  th { background: #EFEADC; font-weight: bold; color: #13202E; }
  code { font-family: DejaVu Sans Mono, monospace; font-size: 7.8px; }
  .diagram-box { border: 1px solid #D8D1BF; padding: 6px; text-align: center; margin: 6px 0; }
  .diagram-box img { max-width: 100%; max-height: 95mm; }
  ul { margin: 4px 0 8px 16px; padding: 0; }
  li { margin-bottom: 2px; font-size: 8.5px; }
  .footer { margin-top: 16px; border-top: 1px solid #D8D1BF; padding-top: 5px; font-size: 8px; color: #4C5A66; }
</style>
</head>
<body>
  <div class="cover">
    <div class="brand">{$orgName} · Rapport technique ({$safeReportType})</div>
    <h1>{$projTitle}</h1>
    <div class="muted">Client : {$clientName} · Site : {$siteLoc} · Référentiel : {$normRef} · Date : {$dateStr} · Moteur v{$engineVer}</div>
    <div class="muted">{$normLimits}</div>
  </div>
  <div class="disclaimer"><strong>AVERTISSEMENT RÉGLEMENTAIRE :</strong> {$disclaimer}</div>
  {$buildingsHtml}
  {$quotationHtml}
  {$issuesHtml}
  <div class="footer">Généré par {$appName} — moteur de calcul v{$engineVer} — Document d'aide à l'ingénierie photovoltaïque et électrique.</div>
</body>
</html>
HTML;
    }
}
