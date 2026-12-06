<?php

declare(strict_types=1);

namespace App\Domains\Quotations\Controllers;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Models\QuotationItem;
use App\Domains\Quotations\Services\QuotationService;
use App\Domains\Reports\Services\SpreadsheetExportService;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class QuotationController extends Controller
{
    public function __construct(
        private readonly QuotationService $service,
        private readonly SpreadsheetExportService $spreadsheetExport,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Quotation::class);
        $user = $request->user();

        $query = Quotation::query()->with(['project:id,reference,name', 'client:id,name']);
        if (! $user->isSuperAdmin()) {
            $query->forOrganization((int) $user->organization_id);
        }

        $projectsQuery = Project::query()->orderByDesc('updated_at');
        if (! $user->isSuperAdmin()) {
            $projectsQuery->forOrganization((int) $user->organization_id);
        }

        return Inertia::render('Quotations/Index', [
            'quotations' => $query->latest('updated_at')->paginate(15)->withQueryString(),
            'projects' => $projectsQuery->get(['id', 'reference', 'name']),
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
        $quotation->load(['project.buildings', 'client', 'items.building:id,code,name']);

        $catalog = EquipmentItem::visibleToOrganization($quotation->organization_id)
            ->where('is_active', true)
            ->orderBy('category')
            ->orderBy('manufacturer')
            ->get(['id', 'category', 'manufacturer', 'model', 'unit_price_usd', 'unit_label']);

        return Inertia::render('Quotations/Show', [
            'quotation' => $quotation,
            'catalog' => $catalog,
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
            'notes' => ['nullable', 'string', 'max:3000'],
            'terms_text' => ['nullable', 'string', 'max:3000'],
        ]);

        $this->service->updateHeader($quotation, $data, $request->user());

        return redirect()->route('quotations.show', $quotation)
            ->with('success', 'Totaux du devis recalculés (USD & CDF).');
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
            'Content-Disposition' => 'attachment; filename="SolarCalc_'.$safeRef.'.xls"',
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
