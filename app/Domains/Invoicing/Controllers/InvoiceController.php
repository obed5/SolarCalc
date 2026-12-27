<?php

declare(strict_types=1);

namespace App\Domains\Invoicing\Controllers;

use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Invoicing\Models\InvoicePayment;
use App\Domains\Invoicing\Services\CommercialDocumentPdf;
use App\Domains\Invoicing\Services\InvoiceService;
use App\Domains\Projects\Support\DemoData;
use App\Domains\Quotations\Models\Quotation;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InvoiceController extends Controller
{
    public function __construct(
        private readonly InvoiceService $service,
        private readonly CommercialDocumentPdf $pdf,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Invoice::class);
        $user = $request->user();

        $query = Invoice::query()->with(['client:id,name', 'project:id,reference,name', 'quotation:id,reference']);
        if (! $user->isSuperAdmin()) {
            $query->forOrganization((int) $user->organization_id);
        }
        $status = $request->string('status')->toString();
        if (in_array($status, Invoice::STATUSES, true)) {
            $query->where('status', $status);
        } elseif ($status === 'unpaid') {
            $query->where('status', '!=', 'cancelled')->where('balance_usd', '>', 0);
        } else {
            $status = '';
        }
        $withoutDemo = $request->has('demo') && ! $request->boolean('demo');
        if ($withoutDemo) {
            DemoData::exclude($query);
        }

        $totalsQuery = Invoice::query()->where('status', '!=', 'cancelled');
        if (! $user->isSuperAdmin()) {
            $totalsQuery->forOrganization((int) $user->organization_id);
        }
        if ($withoutDemo) {
            DemoData::exclude($totalsQuery);
        }

        return Inertia::render('Invoices/Index', [
            'invoices' => $query->latest('issue_date')->latest('id')->paginate(15)->withQueryString(),
            'filters' => ['status' => $status, 'without_demo' => $withoutDemo],
            'totals' => [
                'invoiced_usd' => round((float) (clone $totalsQuery)->sum('total_ttc_usd'), 2),
                'collected_usd' => round((float) (clone $totalsQuery)->sum('amount_paid_usd'), 2),
                'outstanding_usd' => round((float) (clone $totalsQuery)->sum('balance_usd'), 2),
                'overdue_count' => (clone $totalsQuery)->where('balance_usd', '>', 0)->whereDate('due_date', '<', now()->toDateString())->count(),
            ],
        ]);
    }

    public function storeFromQuotation(Request $request, Quotation $quotation): RedirectResponse
    {
        $this->authorize('update', $quotation);
        $this->authorize('create', Invoice::class);

        $data = $request->validate([
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:issue_date'],
            'deposit_requested_pct' => ['nullable', 'numeric', 'between:0,100'],
            'payment_terms' => ['nullable', 'string', 'max:3000'],
            'notes' => ['nullable', 'string', 'max:3000'],
        ]);

        $invoice = $this->service->createFromQuotation($quotation, $data, $request->user());

        return redirect()->route('invoices.show', $invoice)
            ->with('success', "Facture {$invoice->reference} émise depuis le devis {$quotation->reference}.");
    }

    public function show(Invoice $invoice): Response
    {
        $this->authorize('view', $invoice);
        $invoice->load(['client', 'project:id,reference,name', 'quotation:id,reference,title', 'items', 'payments.recorder:id,name']);

        return Inertia::render('Invoices/Show', [
            'invoice' => $invoice,
            'depositRequestedUsd' => $invoice->depositRequestedUsd(),
        ]);
    }

    public function storePayment(Request $request, Invoice $invoice): RedirectResponse
    {
        $this->authorize('update', $invoice);

        $data = $request->validate([
            'paid_at' => ['required', 'date', 'before_or_equal:today'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'amount' => ['required', 'numeric', 'gt:0'],
            'method' => ['required', Rule::in(InvoicePayment::METHODS)],
            'provider' => ['nullable', 'string', 'max:60'],
            'transaction_reference' => ['nullable', 'string', 'max:120'],
            'is_deposit' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $this->service->recordPayment($invoice, $data, $request->user());

        return redirect()->route('invoices.show', $invoice)->with('success', 'Encaissement enregistré.');
    }

    public function destroyPayment(Request $request, Invoice $invoice, InvoicePayment $payment): RedirectResponse
    {
        abort_unless($payment->invoice_id === $invoice->id, 404);
        $this->authorize('update', $invoice);

        $this->service->deletePayment($invoice, $payment, $request->user());

        return redirect()->route('invoices.show', $invoice)->with('success', 'Encaissement supprimé, solde recalculé.');
    }

    public function cancel(Request $request, Invoice $invoice): RedirectResponse
    {
        $this->authorize('update', $invoice);
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:1000']]);

        $this->service->cancel($invoice, $data['reason'], $request->user());

        return redirect()->route('invoices.show', $invoice)->with('success', 'Facture annulée.');
    }

    public function exportPdf(Invoice $invoice): HttpResponse
    {
        $this->authorize('view', $invoice);

        return $this->pdfResponse($this->pdf->invoice($invoice), $invoice->reference);
    }

    public function exportQuotationPdf(Quotation $quotation): HttpResponse
    {
        $this->authorize('view', $quotation);

        return $this->pdfResponse($this->pdf->quotation($quotation), $quotation->reference);
    }

    /** Affiché dans le navigateur (voir / imprimer) ; ?mode=download force l'enregistrement du fichier. */
    private function pdfResponse(string $binary, string $reference): HttpResponse
    {
        $safe = preg_replace('/[^A-Za-z0-9_\-.]/', '_', $reference) ?: 'document';
        $disposition = request()->query('mode') === 'download' ? 'attachment' : 'inline';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => $disposition.'; filename="'.$safe.'.pdf"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
