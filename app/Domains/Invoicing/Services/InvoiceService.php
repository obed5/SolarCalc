<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Invoicing\Models\InvoicePayment;
use App\Domains\Quotations\Models\Quotation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InvoiceService
{
    /** Écart toléré (USD) pour considérer une facture comme soldée. */
    private const CENT = 0.005;

    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /**
     * Convertit un devis accepté en facture. Les lignes sont figées ; la marge, la remise,
     * la main-d'œuvre et le transport du devis sont intégrés pour que la somme des lignes
     * égale exactement le total HT du devis.
     *
     * @param  array<string, mixed>  $data
     */
    public function createFromQuotation(Quotation $quotation, array $data, User $actor): Invoice
    {
        if ($quotation->status !== 'approved') {
            throw ValidationException::withMessages([
                'quotation' => 'Seul un devis accepté par le client peut être converti en facture.',
            ]);
        }

        return DB::transaction(function () use ($quotation, $data, $actor): Invoice {
            $locked = Quotation::whereKey($quotation->id)->lockForUpdate()->firstOrFail();
            $existing = Invoice::where('quotation_id', $locked->id)->where('status', '!=', 'cancelled')->first();
            if ($existing) {
                throw ValidationException::withMessages([
                    'quotation' => "Ce devis est déjà facturé ({$existing->reference}). Annulez la facture existante pour en émettre une nouvelle.",
                ]);
            }

            $locked->load('items');
            $orgId = (int) $locked->organization_id;

            $invoice = Invoice::create([
                'organization_id' => $orgId,
                'quotation_id' => $locked->id,
                'project_id' => $locked->project_id,
                'client_id' => $locked->client_id,
                'reference' => $this->generateReference($orgId),
                'status' => 'issued',
                'issue_date' => $data['issue_date'] ?? now()->toDateString(),
                'due_date' => $data['due_date'] ?? now()->addDays(30)->toDateString(),
                'display_currency' => $locked->display_currency,
                'exchange_rate_usd_cdf' => $locked->exchange_rate_usd_cdf,
                'deposit_requested_pct' => (float) ($data['deposit_requested_pct'] ?? 0),
                'total_ht_usd' => $locked->total_ht_usd,
                'tax_pct' => $locked->tax_pct,
                'tax_amount_usd' => $locked->tax_amount_usd,
                'total_ttc_usd' => $locked->total_ttc_usd,
                'total_ttc_cdf' => $locked->total_ttc_cdf,
                'amount_paid_usd' => 0,
                'balance_usd' => $locked->total_ttc_usd,
                'notes' => $data['notes'] ?? null,
                'payment_terms' => $data['payment_terms'] ?? $this->defaultTerms((float) ($data['deposit_requested_pct'] ?? 0)),
                'created_by' => $actor->id,
            ]);

            $this->copyLines($locked, $invoice);

            $this->activityLogger->log(
                action: 'invoice.created',
                description: "Facture {$invoice->reference} émise depuis le devis {$locked->reference} ({$invoice->total_ttc_usd} USD)",
                subject: $invoice,
                actor: $actor,
                organizationId: $orgId,
            );

            return $invoice->refresh();
        });
    }

    /** @param array<string, mixed> $data */
    public function recordPayment(Invoice $invoice, array $data, User $actor): InvoicePayment
    {
        return DB::transaction(function () use ($invoice, $data, $actor): InvoicePayment {
            $locked = Invoice::whereKey($invoice->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === 'cancelled') {
                throw ValidationException::withMessages(['amount' => 'Impossible d\'encaisser sur une facture annulée.']);
            }
            if ($locked->balance_usd <= self::CENT) {
                throw ValidationException::withMessages(['amount' => 'Cette facture est déjà entièrement réglée.']);
            }

            $currency = $data['currency'] === 'CDF' ? 'CDF' : 'USD';
            $amount = (float) $data['amount'];
            $amountUsd = $currency === 'CDF' ? $amount / $locked->exchange_rate_usd_cdf : $amount;
            $amountUsd = round($amountUsd, 2);

            if ($amountUsd <= 0) {
                throw ValidationException::withMessages(['amount' => 'Le montant doit être strictement positif.']);
            }
            if ($amountUsd > $locked->balance_usd + 0.01) {
                throw ValidationException::withMessages([
                    'amount' => sprintf('Montant supérieur au solde restant (%s USD).', number_format($locked->balance_usd, 2, ',', ' ')),
                ]);
            }

            $isFirst = ! $locked->payments()->exists();
            $payment = $locked->payments()->create([
                'organization_id' => $locked->organization_id,
                'paid_at' => $data['paid_at'] ?? now()->toDateString(),
                'currency' => $currency,
                'amount' => $amount,
                'amount_usd' => min($amountUsd, $locked->balance_usd),
                'method' => $data['method'],
                'provider' => $data['provider'] ?? null,
                'transaction_reference' => $data['transaction_reference'] ?? null,
                'is_deposit' => array_key_exists('is_deposit', $data)
                    ? (bool) $data['is_deposit']
                    : ($isFirst && $amountUsd < $locked->balance_usd - self::CENT),
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $actor->id,
            ]);

            $this->recompute($locked);

            $this->activityLogger->log(
                action: 'invoice.payment_recorded',
                description: sprintf('Encaissement %s %s (%s) sur %s — solde %s USD', number_format($amount, 2, ',', ' '), $currency, $payment->method, $locked->reference, number_format($locked->balance_usd, 2, ',', ' ')),
                subject: $locked,
                actor: $actor,
                organizationId: $locked->organization_id,
            );

            return $payment;
        });
    }

    public function deletePayment(Invoice $invoice, InvoicePayment $payment, User $actor): void
    {
        DB::transaction(function () use ($invoice, $payment, $actor): void {
            $locked = Invoice::whereKey($invoice->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === 'cancelled') {
                throw ValidationException::withMessages(['payment' => 'Facture annulée : les encaissements ne peuvent plus être modifiés.']);
            }
            $payment->delete();
            $this->recompute($locked);

            $this->activityLogger->log(
                action: 'invoice.payment_deleted',
                description: sprintf('Encaissement du %s (%s USD) supprimé sur %s', $payment->paid_at?->format('d/m/Y'), number_format($payment->amount_usd, 2, ',', ' '), $locked->reference),
                subject: $locked,
                actor: $actor,
                organizationId: $locked->organization_id,
            );
        });
    }

    public function cancel(Invoice $invoice, string $reason, User $actor): Invoice
    {
        return DB::transaction(function () use ($invoice, $reason, $actor): Invoice {
            $locked = Invoice::whereKey($invoice->id)->lockForUpdate()->firstOrFail();
            if ($locked->payments()->exists()) {
                throw ValidationException::withMessages([
                    'reason' => 'Des encaissements sont enregistrés : supprimez-les (ou établissez un avoir) avant d\'annuler la facture.',
                ]);
            }
            $locked->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'cancellation_reason' => $reason,
            ]);

            $this->activityLogger->log(
                action: 'invoice.cancelled',
                description: "Facture {$locked->reference} annulée : {$reason}",
                subject: $locked,
                actor: $actor,
                organizationId: $locked->organization_id,
            );

            return $locked;
        });
    }

    public function recompute(Invoice $invoice): Invoice
    {
        $paid = round((float) $invoice->payments()->sum('amount_usd'), 2);
        $balance = round(max(0.0, $invoice->total_ttc_usd - $paid), 2);

        $status = $invoice->status === 'cancelled'
            ? 'cancelled'
            : ($balance <= self::CENT ? 'paid' : ($paid > 0 ? 'partially_paid' : 'issued'));

        $invoice->update([
            'amount_paid_usd' => $paid,
            'balance_usd' => $balance,
            'status' => $status,
        ]);

        return $invoice->refresh();
    }

    private function copyLines(Quotation $quotation, Invoice $invoice): void
    {
        $lines = [];
        foreach ($quotation->items as $it) {
            $lines[] = [
                'equipment_item_id' => $it->equipment_item_id,
                'category' => $it->category,
                'description' => $it->description,
                'unit' => $it->unit,
                'quantity' => (float) $it->quantity,
                'base_total' => (float) $it->line_total_usd,
            ];
        }
        if ((float) $quotation->labor_cost_usd > 0) {
            $lines[] = ['equipment_item_id' => null, 'category' => 'labor', 'description' => 'Main-d\'œuvre (installation et mise en service)', 'unit' => 'forfait', 'quantity' => 1.0, 'base_total' => (float) $quotation->labor_cost_usd];
        }
        if ((float) $quotation->transport_cost_usd > 0) {
            $lines[] = ['equipment_item_id' => null, 'category' => 'transport', 'description' => 'Transport et logistique', 'unit' => 'forfait', 'quantity' => 1.0, 'base_total' => (float) $quotation->transport_cost_usd];
        }

        $baseSum = array_sum(array_column($lines, 'base_total'));
        $target = (float) $quotation->total_ht_usd;
        $factor = $baseSum > 0 ? $target / $baseSum : 0.0;

        $running = 0.0;
        $lastIndex = count($lines) - 1;
        foreach ($lines as $i => $line) {
            $lineTotal = $i === $lastIndex ? round($target - $running, 2) : round($line['base_total'] * $factor, 2);
            $running += $lineTotal;
            $qty = $line['quantity'] > 0 ? $line['quantity'] : 1.0;

            $invoice->items()->create([
                'equipment_item_id' => $line['equipment_item_id'],
                'category' => $line['category'],
                'description' => $line['description'],
                'unit' => $line['unit'],
                'quantity' => $qty,
                'unit_price_usd' => round($lineTotal / $qty, 2),
                'line_total_usd' => $lineTotal,
                'sort_order' => $i + 1,
            ]);
        }
    }

    private function defaultTerms(float $depositPct): string
    {
        $terms = 'Paiement en USD ou en CDF au taux figé indiqué sur la facture. Espèces, Mobile Money ou virement bancaire.';
        if ($depositPct > 0) {
            $terms .= sprintf(' Acompte de %s %% exigible à la commande ; solde à la mise en service.', rtrim(rtrim(number_format($depositPct, 2, ',', ''), '0'), ','));
        }

        return $terms;
    }

    private function generateReference(int $organizationId): string
    {
        $year = now()->format('Y');
        $count = Invoice::where('organization_id', $organizationId)
            ->whereYear('created_at', $year)
            ->count() + 1;

        do {
            $ref = sprintf('FAC-%s-%04d', $year, $count);
            $exists = Invoice::where('organization_id', $organizationId)->where('reference', $ref)->exists();
            $count++;
        } while ($exists);

        return $ref;
    }
}
