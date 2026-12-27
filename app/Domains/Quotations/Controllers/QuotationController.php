<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Controllers;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Support\DemoData;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Models\QuotationItem;
use App\Domains\Quotations\Services\QuotationConsistencyService;
use App\Domains\Quotations\Services\QuotationService;
use App\Domains\Reports\Services\SpreadsheetExportService;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Engine\Finance\FinancialAnalysisEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class QuotationController extends Controller
{
    public function __construct(
        private readonly QuotationService $service,
        private readonly SpreadsheetExportService $spreadsheetExport,
        private readonly QuotationConsistencyService $consistency,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Quotation::class);
        $user = $request->user();

        $query = Quotation::query()->with(['project:id,reference,name', 'client:id,name']);
        if (! $user->isSuperAdmin()) {
            $query->forOrganization((int) $user->organization_id);
        }
        $status = $request->string('status')->toString();
        if (in_array($status, Quotation::STATUSES, true)) {
            $query->where('status', $status);
        } else {
            $status = '';
        }
        $withoutDemo = $request->has('demo') && ! $request->boolean('demo');
        if ($withoutDemo) {
            DemoData::exclude($query);
        }

        $projectsQuery = Project::query()->orderByDesc('updated_at');
        if (! $user->isSuperAdmin()) {
            $projectsQuery->forOrganization((int) $user->organization_id);
        }

        return Inertia::render('Quotations/Index', [
            'quotations' => $query->latest('updated_at')->paginate(15)->withQueryString(),
            'filters' => ['status' => $status, 'without_demo' => $withoutDemo],
            'projects' => $projectsQuery->get(['id', 'reference', 'name', 'activity']),
            'latestRate' => $user->organization_id ? $this->service->latestUsdCdfRate((int) $user->organization_id) : 2850.0,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->authorize('create', Quotation::class);
        $user = $request->user();

        $data = $request->validate([
            'project_id' => ['required', 'integer', 'exists:projects,id'],
            'title' => ['required', 'string', 'max:255'],
            'display_currency' => ['required', Rule::in(['USD', 'CDF'])],
            'exchange_rate_usd_cdf' => ['required', 'numeric', 'gt:0'],
            'labor_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'transport_cost_usd' => ['nullable', 'numeric', 'min:0'],
            'margin_pct' => ['nullable', 'numeric', 'between:0,100'],
            'discount_pct' => ['nullable', 'numeric', 'between:0,90'],
            'tax_pct' => ['nullable', 'numeric', 'between:0,50'],
            'auto_populate_bom' => ['boolean'],
        ]);

        $project = Project::with('buildings')->findOrFail($data['project_id']);
        $this->authorize('view', $project);

        $quotation = $this->service->create($project, $data, $user, (bool) ($data['auto_populate_bom'] ?? true));

        return redirect()->route('quotations.show', $quotation)
            ->with('success', "Devis {$quotation->reference} généré.");
    }

    public function show(Request $request, Quotation $quotation): Response
    {
        $this->authorize('view', $quotation);
        $quotation->load(['project.buildings', 'client', 'organization:id,name,phone,email', 'items.building:id,code,name']);

        $catalog = EquipmentItem::visibleToOrganization($quotation->organization_id)
            ->where('is_active', true)
            ->orderBy('category')
            ->orderBy('manufacturer')
            ->get(['id', 'category', 'manufacturer', 'model', 'unit_price_usd', 'unit_label']);

        $financialRuns = CalculationRun::where('project_id', $quotation->project_id)
            ->where('module_type', FinancialAnalysisEngine::MODULE_TYPE)
            ->where('is_current', true)
            ->with('building:id,code,name')
            ->get(['id', 'building_id', 'status', 'version_number', 'outputs_json', 'inputs_json', 'created_at']);

        return Inertia::render('Quotations/Show', [
            'quotation' => $quotation,
            'catalog' => $catalog,
            'consistency' => $this->consistency->check($quotation),
            'financialRuns' => $financialRuns,
            'canSaveContact' => $quotation->client !== null && $request->user()->can('update', $quotation->client),
            'invoice' => $quotation->invoices()->whereNot('status', 'cancelled')->latest('id')->first(['id', 'reference', 'status', 'total_ttc_usd', 'amount_paid_usd', 'balance_usd']),
        ]);
    }

    public function update(Request $request, Quotation $quotation): RedirectResponse
    {
        $this->authorize('update', $quotation);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'status' => ['required', Rule::in(['draft', 'sent', 'approved', 'rejected', 'expired'])],
            'display_currency' => ['required', Rule::in(['USD', 'CDF'])],
            'exchange_rate_usd_cdf' => ['required', 'numeric', 'gt:0'],
            'labor_cost_usd' => ['required', 'numeric', 'min:0'],
            'transport_cost_usd' => ['required', 'numeric', 'min:0'],
            'margin_pct' => ['required', 'numeric', 'between:0,100'],
            'discount_pct' => ['required', 'numeric', 'between:0,90'],
            'tax_pct' => ['required', 'numeric', 'between:0,50'],
            'valid_until' => ['sometimes', 'required', 'date'],
            'notes' => ['nullable', 'string', 'max:3000'],
            'terms_text' => ['nullable', 'string', 'max:3000'],
        ]);

        $updated = $this->service->updateHeader($quotation, $data, $request->user());

        if (in_array($updated->status, ['sent', 'approved'], true)) {
            $report = $this->consistency->check($updated);
            if ($report['counts']['error'] > 0) {
                return redirect()->route('quotations.show', $quotation)
                    ->with('warning', sprintf(
                        'Devis enregistré, mais %d écart(s) bloquant(s) avec l\'étude subsistent : vérifiez la section « Cohérence avec l\'étude » avant de le remettre au client.',
                        $report['counts']['error']
                    ));
            }
        }

        return redirect()->route('quotations.show', $quotation)
            ->with('success', 'Totaux du devis recalculés (USD & CDF).');
    }

    /** L'utilisateur confirme avoir envoyé le devis ; l'application n'envoie rien elle-même. */
    public function markSent(Request $request, Quotation $quotation): RedirectResponse
    {
        $this->authorize('update', $quotation);

        $data = $request->validate([
            'via' => ['required', Rule::in(['whatsapp', 'email', 'other'])],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:255'],
        ]);
        if (! in_array($quotation->status, ['draft', 'sent'], true)) {
            throw ValidationException::withMessages(['via' => 'Ce devis est déjà clos : remettez-le en brouillon avant de l\'envoyer.']);
        }

        $this->service->markSent($quotation, $data['via'], $request->user());

        // Complète la fiche client, sans jamais remplacer une coordonnée existante.
        $client = $quotation->client;
        if ($client !== null && $request->user()->can('update', $client)) {
            $client->update(array_filter([
                'phone' => blank($client->phone) ? ($data['phone'] ?? null) : null,
                'email' => blank($client->email) ? ($data['email'] ?? null) : null,
            ]));
        }

        return redirect()->route('quotations.show', $quotation)
            ->with('success', "Envoi du devis {$quotation->reference} enregistré.");
    }

    public function addItem(Request $request, Quotation $quotation): RedirectResponse
    {
        $this->authorize('update', $quotation);
        $orgId = $quotation->organization_id;

        $data = $request->validate([
            'equipment_item_id' => [
                'nullable',
                'integer',
                Rule::exists(EquipmentItem::class, 'id')->where(function ($query) use ($orgId): void {
                    $query->whereNull('organization_id')->orWhere('organization_id', $orgId);
                }),
            ],
            'category' => ['required', Rule::in(['equipment', 'labor', 'transport', 'civil', 'service', 'other'])],
            'description' => ['required', 'string', 'max:255'],
            'unit' => ['required', 'string', 'max:40'],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'unit_price_usd' => ['required', 'numeric', 'min:0'],
            'margin_pct' => ['nullable', 'numeric', 'between:0,100'],
        ]);

        $this->service->addItem($quotation, $data);

        return redirect()->route('quotations.show', $quotation)
            ->with('success', 'Ligne ajoutée au devis.');
    }

    public function updateItem(Request $request, Quotation $quotation, QuotationItem $item): RedirectResponse
    {
        abort_unless($item->quotation_id === $quotation->id, 404);
        $this->authorize('update', $quotation);

        $data = $request->validate([
            'description' => ['required', 'string', 'max:255'],
            'unit' => ['required', 'string', 'max:40'],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'unit_price_usd' => ['required', 'numeric', 'min:0'],
            'margin_pct' => ['nullable', 'numeric', 'between:0,100'],
        ]);

        $this->service->updateItem($quotation, $item, $data);

        return redirect()->route('quotations.show', $quotation)
            ->with('success', 'Ligne du devis mise à jour et totaux recalculés.');
    }

    public function exportExcel(Request $request, Quotation $quotation): HttpResponse
    {
        $this->authorize('view', $quotation);
        abort_unless($request->user()->can('reports.export'), 403);

        $xml = $this->spreadsheetExport->exportQuotationExcelXml($quotation);
        $safeRef = preg_replace('/[^A-Za-z0-9_\-.]/', '_', $quotation->reference) ?: 'devis';

        return response($xml, 200, [
            'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.preg_replace('/[^A-Za-z0-9]+/', '_', (string) config('app.name')).'_'.$safeRef.'.xls"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function removeItem(Quotation $quotation, QuotationItem $item): RedirectResponse
    {
        abort_unless($item->quotation_id === $quotation->id, 404);
        $this->authorize('update', $quotation);

        $this->service->removeItem($quotation, $item);

        return redirect()->route('quotations.show', $quotation)
            ->with('success', 'Ligne retirée du devis.');
    }

    public function syncDiagramBom(Request $request, Quotation $quotation): RedirectResponse
    {
        $this->authorize('update', $quotation);
        $added = $this->service->syncFromDiagramBom($quotation, $request->user());

        return redirect()->route('quotations.show', $quotation)
            ->with(
                $added > 0 ? 'success' : 'warning',
                $added > 0
                    ? "{$added} poste(s) BOM & métrés câbles (+10% marge pose) importé(s) depuis les schémas du projet. Renseignez leurs prix unitaires si nécessaire."
                    : 'Aucun nouveau poste ou métré câble à importer depuis les schémas.'
            );
    }

    public function destroy(Quotation $quotation): RedirectResponse
    {
        $this->authorize('delete', $quotation);
        $quotation->delete();

        return redirect()->route('quotations.index')
            ->with('success', 'Devis archivé.');
    }
}
