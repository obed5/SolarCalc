<?php

declare(strict_types=1);

namespace App\Domains\SolarSizing\Controllers;

use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Services\QuotationService;
use App\Domains\SolarSizing\Services\QuickSizingService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class QuickSizingController extends Controller
{
    public function __construct(
        private readonly QuickSizingService $service,
        private readonly QuotationService $quotations,
    ) {}

    public function create(Request $request): Response
    {
        $this->authorizeQuick($request);
        $orgId = (int) $request->user()->organization_id;
        $catalog = $this->service->catalog($orgId);

        return Inertia::render('QuickSizing/Create', [
            'clients' => Client::where('organization_id', $orgId)->orderBy('name')->get(['id', 'name', 'city']),
            'panels' => $catalog['panels'],
            'batteries' => $catalog['batteries'],
            'inverters' => $catalog['inverters'],
            'exchangeRate' => $this->quotations->latestUsdCdfRate($orgId),
            'applianceLibrary' => \App\Domains\EnergyConsumption\Models\ApplianceTemplate::pickerList($orgId),
        ]);
    }

    public function preview(Request $request): JsonResponse
    {
        $this->authorizeQuick($request);
        $orgId = (int) $request->user()->organization_id;
        $data = $request->validate(QuickSizingService::rules($orgId, forSave: false));

        return response()->json($this->service->preview($data, $orgId));
    }

    public function store(Request $request): RedirectResponse
    {
        $this->authorizeQuick($request);
        $orgId = (int) $request->user()->organization_id;
        $data = $request->validate(QuickSizingService::rules($orgId));

        $quotation = $this->service->store($data, $request->user());

        return redirect()->route('quotations.show', $quotation)
            ->with('success', "Projet et devis {$quotation->reference} créés depuis le dimensionnement rapide. L'étude complète reste modifiable.");
    }

    private function authorizeQuick(Request $request): void
    {
        $user = $request->user();
        abort_unless($user->organization_id !== null, 403, 'Rattachez votre compte à une organisation.');
        $this->authorize('create', Project::class);
        $this->authorize('create', Quotation::class);
        abort_unless($user->can('studies.run'), 403);
    }
}
