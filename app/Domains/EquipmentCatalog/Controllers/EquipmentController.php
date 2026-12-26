<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Controllers;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Requests\EquipmentRequest;
use App\Domains\EquipmentCatalog\Services\EquipmentCatalogService;
use App\Domains\EquipmentCatalog\Services\EquipmentReadiness;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class EquipmentController extends Controller
{
    public function __construct(
        private readonly EquipmentCatalogService $service,
        private readonly EquipmentReadiness $readiness,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', EquipmentItem::class);
        $user = $request->user();

        $query = EquipmentItem::query();
        if (! $user->isSuperAdmin()) {
            $query->visibleToOrganization($user->organization_id);
        }

        // État des fiches sur tout le catalogue visible, avant les filtres d'affichage.
        $byStatus = (clone $query)->whereIn('category', EquipmentReadiness::categories())
            ->get(['id', 'category', 'specs_json'])
            ->groupBy(fn (EquipmentItem $item): string => $this->readiness->assess($item)['status']);
        $withoutPrice = (clone $query)->whereNull('unit_price_usd')->count();

        $sheet = $request->string('sheet')->toString();
        if (in_array($sheet, EquipmentReadiness::STATUSES, true)) {
            $query->whereIn('id', $byStatus->get($sheet)?->pluck('id') ?? []);
        } elseif ($sheet === 'no_price') {
            $query->whereNull('unit_price_usd');
        } else {
            $sheet = '';
        }

        if ($category = $request->input('category')) {
            $query->where('category', $category);
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('manufacturer', 'like', "%{$search}%")
                    ->orWhere('model', 'like', "%{$search}%")
                    ->orWhere('datasheet_reference', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        $items = $query->orderBy('category')->orderBy('manufacturer')->orderBy('model')
            ->paginate(16)
            ->withQueryString();
        $items->getCollection()->each(fn (EquipmentItem $item) => $item
            ->setAttribute('can_manage', $user->can('update', $item))
            ->setAttribute('readiness', $this->readiness->assess($item)));

        return Inertia::render('Catalog/Index', [
            'items' => $items,
            'filters' => [
                'category' => $category ?? '',
                'search' => $search,
                'sheet' => $sheet,
            ],
            'sheets' => [
                ...collect(EquipmentReadiness::STATUSES)->mapWithKeys(fn (string $s): array => [$s => $byStatus->get($s)?->count() ?? 0])->all(),
                'no_price' => $withoutPrice,
            ],
        ]);
    }

    public function store(EquipmentRequest $request): RedirectResponse
    {
        $this->authorize('create', EquipmentItem::class);
        $this->service->create($request->validated(), $request->user(), $request->file('datasheet_file'));

        return redirect()->route('catalog.index')
            ->with('success', 'Équipement ajouté au catalogue avec sa référence fiche technique.');
    }

    public function update(EquipmentRequest $request, EquipmentItem $equipment): RedirectResponse
    {
        $this->authorize('update', $equipment);
        $this->service->update($equipment, $request->validated(), $request->user(), $request->file('datasheet_file'));

        // Retour à la même liste filtrée, pour compléter les fiches l'une après l'autre.
        return redirect()->back(fallback: route('catalog.index'))
            ->with('success', 'Fiche équipement mise à jour.');
    }

    public function downloadDatasheet(EquipmentItem $equipment): BinaryFileResponse
    {
        $this->authorize('view', $equipment);
        abort_unless(
            $equipment->datasheet_file_path && Storage::disk('local')->exists($equipment->datasheet_file_path),
            404
        );

        $safeName = preg_replace('/[^A-Za-z0-9_\-.]/', '_', "{$equipment->manufacturer}_{$equipment->model}_datasheet.pdf");

        return response()->file(Storage::disk('local')->path($equipment->datasheet_file_path), [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => (request()->query('mode') === 'download' ? 'attachment' : 'inline').'; filename="'.$safeName.'"',
        ]);
    }

    public function destroy(Request $request, EquipmentItem $equipment): RedirectResponse
    {
        $this->authorize('delete', $equipment);
        $this->service->delete($equipment, $request->user());

        return redirect()->route('catalog.index')
            ->with('success', 'Équipement archivé (les études existantes restent intactes).');
    }
}
