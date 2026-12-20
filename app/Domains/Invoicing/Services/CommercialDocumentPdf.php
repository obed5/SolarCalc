<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Services;

use App\Domains\Administration\Models\Organization;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Engine\Finance\FinancialAnalysisEngine;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\Storage;

/**
 * PDF commerciaux (devis, facture) émis au nom de l'organisation de l'utilisateur :
 * en-tête, coordonnées, identifiant fiscal et logo de l'entreprise, jamais ceux d'un tiers.
 */
class CommercialDocumentPdf
{
    public function quotation(Quotation $q): string
    {
        $q->loadMissing(['organization', 'client', 'project', 'items']);

        $rows = '';
        foreach ($q->items as $it) {
            $rows .= $this->row($it->description, $it->unit, (float) $it->quantity, (float) $it->unit_price_usd, (float) $it->line_total_usd);
        }
        if ((float) $q->labor_cost_usd > 0) {
            $rows .= $this->row('Main-d\'œuvre', 'forfait', 1, (float) $q->labor_cost_usd, (float) $q->labor_cost_usd);
        }
        if ((float) $q->transport_cost_usd > 0) {
            $rows .= $this->row('Transport', 'forfait', 1, (float) $q->transport_cost_usd, (float) $q->transport_cost_usd);
        }

        $adjustments = '';
        if ((float) $q->margin_pct > 0 || (float) $q->discount_pct > 0) {
            $adjustments = '<tr><td>Ajustements commerciaux'.((float) $q->discount_pct > 0 ? ' (remise '.$this->pct($q->discount_pct).')' : '').'</td><td class="r">inclus</td></tr>';
        }

        $totals = $adjustments
            .'<tr><td>Total HT</td><td class="r">'.$this->usd($q->total_ht_usd).'</td></tr>'
            .'<tr><td>TVA '.$this->pct($q->tax_pct).'</td><td class="r">'.$this->usd($q->tax_amount_usd).'</td></tr>'
            .'<tr class="grand"><td>TOTAL TTC</td><td class="r">'.$this->usd($q->total_ttc_usd).'<br><span class="small">≈ '.$this->cdf($q->total_ttc_cdf).'</span></td></tr>';

        $financial = $this->financialBlock($q);
        $validity = $q->valid_until ? 'Valable jusqu\'au '.$q->valid_until->format('d/m/Y') : 'Validité : 30 jours';

        $body = $this->partiesBlock($q->organization, $q->client?->name, $q->project?->name, $q->project?->city)
            .'<table class="lines"><tr><th>Désignation</th><th>Unité</th><th class="r">Qté</th><th class="r">P.U. (USD)</th><th class="r">Total (USD)</th></tr>'.$rows.'</table>'
            .'<table class="totals">'.$totals.'</table>'
            .'<p class="small">Taux de change figé : 1 USD = '.number_format($q->exchange_rate_usd_cdf, 2, ',', ' ').' CDF (au '.$q->exchange_rate_date?->format('d/m/Y').'). '.e($validity).'.</p>'
            .($q->terms_text ? '<h3>Conditions</h3><p>'.nl2br(e($q->terms_text)).'</p>' : '')
            .$financial;

        return $this->render($q->organization, 'DEVIS', $q->reference, $q->created_at?->format('d/m/Y') ?? now()->format('d/m/Y'), $body);
    }

    public function invoice(Invoice $inv): string
    {
        $inv->loadMissing(['organization', 'client', 'project', 'items', 'payments', 'quotation']);

        $rows = '';
        foreach ($inv->items as $it) {
            $rows .= $this->row($it->description, $it->unit, (float) $it->quantity, (float) $it->unit_price_usd, (float) $it->line_total_usd);
        }

        $paymentsRows = '';
        foreach ($inv->payments as $p) {
            $paymentsRows .= '<tr><td>'.$p->paid_at?->format('d/m/Y').'</td><td>'.e($this->methodLabel($p->method).($p->provider ? ' — '.$p->provider : '')).'</td><td>'.e((string) $p->transaction_reference).'</td><td class="r">'
                .($p->currency === 'CDF' ? $this->cdf($p->amount).' ('.$this->usd($p->amount_usd).')' : $this->usd($p->amount_usd)).($p->is_deposit ? ' · acompte' : '').'</td></tr>';
        }

        $deposit = $inv->deposit_requested_pct > 0
            ? '<tr><td>Acompte demandé ('.$this->pct($inv->deposit_requested_pct).')</td><td class="r">'.$this->usd($inv->depositRequestedUsd()).'</td></tr>'
            : '';

        $totals = '<tr><td>Total HT</td><td class="r">'.$this->usd($inv->total_ht_usd).'</td></tr>'
            .'<tr><td>TVA '.$this->pct($inv->tax_pct).'</td><td class="r">'.$this->usd($inv->tax_amount_usd).'</td></tr>'
            .'<tr class="grand"><td>TOTAL TTC</td><td class="r">'.$this->usd($inv->total_ttc_usd).'<br><span class="small">≈ '.$this->cdf($inv->total_ttc_cdf).'</span></td></tr>'
            .$deposit
            .'<tr><td>Déjà réglé</td><td class="r">'.$this->usd($inv->amount_paid_usd).'</td></tr>'
            .'<tr class="grand"><td>RESTE À PAYER</td><td class="r">'.$this->usd($inv->balance_usd).'<br><span class="small">≈ '.$this->cdf($inv->balance_usd * $inv->exchange_rate_usd_cdf).'</span></td></tr>';

        $status = match ($inv->status) {
            'paid' => '<div class="stamp ok">ACQUITTÉE</div>',
            'cancelled' => '<div class="stamp ko">ANNULÉE</div>',
            default => '',
        };

        $body = $status
            .$this->partiesBlock($inv->organization, $inv->client?->name, $inv->project?->name, $inv->project?->city)
            .'<p class="small">Devis d\'origine : '.e((string) $inv->quotation?->reference).' · Échéance : '.($inv->due_date?->format('d/m/Y') ?? '—').'</p>'
            .'<table class="lines"><tr><th>Désignation</th><th>Unité</th><th class="r">Qté</th><th class="r">P.U. (USD)</th><th class="r">Total (USD)</th></tr>'.$rows.'</table>'
            .'<table class="totals">'.$totals.'</table>'
            .($paymentsRows !== '' ? '<h3>Règlements reçus</h3><table class="lines"><tr><th>Date</th><th>Mode</th><th>Référence</th><th class="r">Montant</th></tr>'.$paymentsRows.'</table>' : '')
            .'<p class="small">Taux de change figé : 1 USD = '.number_format($inv->exchange_rate_usd_cdf, 2, ',', ' ').' CDF.</p>'
            .($inv->payment_terms ? '<h3>Conditions de règlement</h3><p>'.nl2br(e($inv->payment_terms)).'</p>' : '');

        return $this->render($inv->organization, 'FACTURE', $inv->reference, $inv->issue_date?->format('d/m/Y') ?? now()->format('d/m/Y'), $body);
    }

    private function financialBlock(Quotation $q): string
    {
        $run = CalculationRun::where('project_id', $q->project_id)
            ->where('module_type', FinancialAnalysisEngine::MODULE_TYPE)
            ->where('is_current', true)
            ->latest('created_at')
            ->first();
        $o = $run?->outputs_json;
        if (! $o || empty($o['cashflows'])) {
            return '';
        }

        $payback = $o['payback_years'] !== null ? number_format((float) $o['payback_years'], 1, ',', ' ').' ans' : 'non remboursé sur la période';

        return '<h3>Rentabilité estimée pour le client</h3><table class="totals wide">'
            .'<tr><td>Coût actuel de l\'énergie (réseau / groupe)</td><td class="r">'.$this->usd($o['baseline_annual_cost']).' / an</td></tr>'
            .'<tr><td>Économie nette la 1re année</td><td class="r">'.$this->usd($o['year1_net_savings']).'</td></tr>'
            .'<tr><td>Retour sur investissement (remplacements compris)</td><td class="r">'.e($payback).'</td></tr>'
            .'<tr><td>Gain net sur '.(int) $o['analysis_years'].' ans</td><td class="r">'.$this->usd($o['net_gain']).'</td></tr>'
            .'<tr><td>CO₂ évité sur la période</td><td class="r">'.number_format((float) $o['co2_avoided_total_t'], 1, ',', ' ').' t</td></tr>'
            .'</table><p class="small">Estimation indicative selon les hypothèses de l\'étude (hausse de l\'énergie, entretien, remplacements). Ne constitue pas une garantie de résultat.</p>';
    }

    private function partiesBlock(?Organization $org, ?string $clientName, ?string $projectName, ?string $city): string
    {
        $issuer = '<strong>'.e($org?->legal_name ?: ($org?->name ?? '')).'</strong>'
            .($org?->address ? '<br>'.nl2br(e($org->address)) : '')
            .($org?->phone ? '<br>Tél. : '.e($org->phone) : '')
            .($org?->email ? '<br>'.e($org->email) : '')
            .($org?->tax_id ? '<br>N° fiscal / RCCM : '.e($org->tax_id) : '');

        $client = '<strong>'.e($clientName ?? '—').'</strong>'
            .($projectName ? '<br>Projet : '.e($projectName) : '')
            .($city ? '<br>Site : '.e($city) : '');

        return '<table class="parties"><tr><td><span class="label">Émis par</span><br>'.$issuer.'</td><td><span class="label">Client</span><br>'.$client.'</td></tr></table>';
    }

    private function render(?Organization $org, string $kind, string $reference, string $date, string $body): string
    {
        $logo = '';
        if ($org?->logo_path && Storage::disk('local')->exists($org->logo_path)) {
            $mime = Storage::disk('local')->mimeType($org->logo_path) ?: 'image/png';
            if (in_array($mime, ['image/png', 'image/jpeg'], true)) {
                $logo = '<img class="logo" src="data:'.$mime.';base64,'.base64_encode(Storage::disk('local')->get($org->logo_path)).'">';
            }
        }
        $orgName = e($org?->name ?? '');
        $kindE = e($kind);
        $refE = e($reference);
        $dateE = e($date);
        $footer = e(trim(($org?->legal_name ?: $org?->name ?? '').($org?->tax_id ? ' · '.$org->tax_id : '')));

        $html = <<<HTML
<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 9.5px; color: #15222E; line-height: 1.4; }
  .head { border-bottom: 2px solid #C4680E; padding-bottom: 8px; margin-bottom: 12px; }
  .head td { border: none; vertical-align: top; }
  .logo { max-height: 48px; max-width: 160px; }
  .org { font-size: 13px; font-weight: bold; color: #0D5C75; }
  .kind { font-size: 20px; font-weight: bold; letter-spacing: 2px; text-align: right; }
  .meta { text-align: right; color: #52606D; }
  table { width: 100%; border-collapse: collapse; }
  .parties td { width: 50%; border: 1px solid #D6D3C8; padding: 6px 8px; vertical-align: top; }
  .label { font-size: 8px; text-transform: uppercase; color: #52606D; letter-spacing: 1px; }
  .lines { margin-top: 10px; }
  .lines th { background: #0D5C75; color: #fff; padding: 5px 6px; text-align: left; font-size: 8.5px; }
  .lines td { border-bottom: 1px solid #ECEAE2; padding: 4px 6px; font-size: 8.8px; }
  .r { text-align: right; }
  .totals { width: 55%; margin: 10px 0 0 45%; }
  .totals.wide { width: 100%; margin-left: 0; }
  .totals td { padding: 4px 6px; border-bottom: 1px solid #ECEAE2; }
  .grand td { font-weight: bold; font-size: 10.5px; background: #FDF3E3; }
  .small { font-size: 8px; color: #52606D; }
  h3 { font-size: 10.5px; color: #0D5C75; margin: 12px 0 4px; }
  .stamp { float: right; border: 2px solid; padding: 3px 10px; font-weight: bold; transform: rotate(-6deg); }
  .stamp.ok { color: #18794E; } .stamp.ko { color: #B91C1C; }
  .footer { margin-top: 18px; border-top: 1px solid #D6D3C8; padding-top: 5px; font-size: 7.5px; color: #52606D; text-align: center; }
</style></head><body>
<table class="head"><tr>
  <td>{$logo}<div class="org">{$orgName}</div></td>
  <td><div class="kind">{$kindE}</div><div class="meta">N° {$refE}<br>Date : {$dateE}</div></td>
</tr></table>
{$body}
<div class="footer">{$footer}</div>
</body></html>
HTML;

        $options = new Options;
        $options->set('isRemoteEnabled', false);
        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        return (string) $dompdf->output();
    }

    private function row(string $desc, string $unit, float $qty, float $pu, float $total): string
    {
        return '<tr><td>'.e($desc).'</td><td>'.e($unit).'</td><td class="r">'.rtrim(rtrim(number_format($qty, 3, ',', ' '), '0'), ',')
            .'</td><td class="r">'.number_format($pu, 2, ',', ' ').'</td><td class="r">'.number_format($total, 2, ',', ' ').'</td></tr>';
    }

    private function usd(mixed $v): string
    {
        return number_format((float) $v, 2, ',', ' ').' USD';
    }

    private function cdf(mixed $v): string
    {
        return number_format((float) $v, 0, ',', ' ').' CDF';
    }

    private function pct(mixed $v): string
    {
        return rtrim(rtrim(number_format((float) $v, 2, ',', ''), '0'), ',').' %';
    }

    public function methodLabel(string $method): string
    {
        return [
            'cash' => 'Espèces',
            'mobile_money' => 'Mobile Money',
            'bank_transfer' => 'Virement bancaire',
            'cheque' => 'Chèque',
            'card' => 'Carte',
            'other' => 'Autre',
        ][$method] ?? $method;
    }
}
