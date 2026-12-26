<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Controllers;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Services\EquipmentCatalogService;
use App\Domains\EquipmentCatalog\Services\EquipmentImport;
use App\Domains\EquipmentCatalog\Services\EquipmentWorkbook;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Aller-retour Excel du catalogue : export, aperçu des différences, puis enregistrement sur validation. */
class EquipmentSpreadsheetController extends Controller
{
    private const FILE_NAME = 'catalog_import_name';

    public function __construct(
        private readonly EquipmentCatalogService $catalog,
        private readonly EquipmentWorkbook $workbook,
        private readonly EquipmentImport $import,
    ) {}

    public function export(Request $request): BinaryFileResponse
    {
        $this->authorize('viewAny', EquipmentItem::class);
        abort_unless($request->user()->can('reports.export'), 403);

        $path = storage_path('framework/cache/catalogue-'.Str::uuid().'.xlsx');
        $this->workbook->write($this->catalog->filtered($request->user(), EquipmentController::filters($request))->get(), $path);

        return response()->download($path, 'Catalogue_'.now()->format('Y-m-d').'.xlsx', [
            'X-Content-Type-Options' => 'nosniff',
        ])->deleteFileAfterSend();
    }

    public function show(Request $request): Response|RedirectResponse
    {
        $this->authorize('create', EquipmentItem::class);
        $user = $request->user();
        $analysis = null;

        if ($request->session()->has(self::FILE_NAME) && Storage::disk('local')->exists($this->path($user))) {
            try {
                $analysis = $this->import->analyze(Storage::disk('local')->path($this->path($user)), $user);
                $analysis['rows'] = array_map(static fn (array $row): array => Arr::except($row, ['values']), $analysis['rows']);
                $analysis['file_name'] = $request->session()->get(self::FILE_NAME);
            } catch (RuntimeException) {
                $this->forget($request);
            }
        }

        return Inertia::render('Catalog/Import', [
            'analysis' => $analysis,
            'canExport' => $user->can('reports.export'),
        ]);
    }

    public function upload(Request $request): RedirectResponse
    {
        $this->authorize('create', EquipmentItem::class);
        $request->validate(
            ['file' => ['required', 'file', 'extensions:xlsx', 'max:5120']],
            ['file.extensions' => 'Choisissez un classeur Excel au format .xlsx.'],
        );

        $file = $request->file('file');
        try {
            $this->import->analyze($file->getRealPath(), $request->user());
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        }

        $file->storeAs(dirname($this->path($request->user())), basename($this->path($request->user())), 'local');
        $request->session()->put(self::FILE_NAME, Str::limit($file->getClientOriginalName(), 120));

        return redirect()->route('catalog.import');
    }

    public function apply(Request $request): RedirectResponse
    {
        $this->authorize('create', EquipmentItem::class);
        $data = $request->validate(['fingerprint' => ['required', 'string', 'size:64']]);
        $path = $this->path($request->user());

        if (! Storage::disk('local')->exists($path)) {
            return redirect()->route('catalog.import')->with('warning', 'Choisissez à nouveau votre fichier Excel.');
        }

        try {
            $done = $this->import->apply(Storage::disk('local')->path($path), $data['fingerprint'], $request->user());
        } catch (RuntimeException $e) {
            report($e);

            return redirect()->route('catalog.import')->with('error', 'Import annulé, rien n’a été enregistré. Réessayez avec votre fichier.');
        }
        if ($done === null) {
            return redirect()->route('catalog.import')
                ->with('warning', 'Le catalogue a changé depuis l’aperçu : vérifiez la nouvelle liste, puis validez à nouveau.');
        }

        $this->forget($request);

        return redirect()->route('catalog.index')
            ->with('success', "Import terminé : {$done['update']} article(s) modifié(s), {$done['create']} ajouté(s).");
    }

    /** Un seul fichier en attente par utilisateur, remplacé à chaque envoi et supprimé après l'import. */
    private function path(User $user): string
    {
        return "catalog-imports/{$user->id}.xlsx";
    }

    private function forget(Request $request): void
    {
        Storage::disk('local')->delete($this->path($request->user()));
        $request->session()->forget(self::FILE_NAME);
    }
}
