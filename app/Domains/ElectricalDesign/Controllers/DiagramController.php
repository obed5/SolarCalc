<?php

declare(strict_types=1);

namespace App\Domains\ElectricalDesign\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\ElectricalDesign\Models\DiagramVersion;
use App\Domains\ElectricalDesign\Services\DiagramService;
use App\Domains\Projects\Models\Project;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class DiagramController extends Controller
{
    public function __construct(
        private readonly DiagramService $service,
    ) {}

    public function index(Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);

        $diagrams = Diagram::where('building_id', $building->id)
            ->withCount('versions')
            ->latest('updated_at')
            ->get();

        return Inertia::render('ElectricalEditor/Index', [
            'project' => $project->load('client:id,name'),
            'building' => $building,
            'diagrams' => $diagrams,
        ]);
    }

    public function store(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('create', [Diagram::class, $building]);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'diagram_type' => ['required', Rule::in(['single_line', 'multi_line', 'pv_schematic', 'control_circuit', 'architectural_plan'])],
            'standard_code' => ['nullable', 'string', 'max:32'],
        ]);

        $diagram = $this->service->create($building, $data, $request->user());

        return redirect()->route('projects.buildings.diagrams.show', [$project, $building, $diagram])
            ->with('success', "Schéma « {$diagram->title} » créé.");
    }

    public function show(Request $request, Project $project, Building $building, Diagram $diagram): Response
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('view', $diagram);

        $requestedVersion = $request->integer('version', $diagram->current_version_number);
        $activeVersion = $diagram->versions()
            ->where('version_number', $requestedVersion)
            ->first()
            ?? $diagram->versions()->firstOrFail();

        $versions = $diagram->versions()
            ->get(['id', 'version_number', 'change_note', 'created_at']);

        return Inertia::render('ElectricalEditor/Show', [
            'project' => $project->load('client:id,name'),
            'building' => $building,
            'diagram' => $diagram,
            'activeVersion' => $activeVersion,
            'versions' => $versions,
        ]);
    }

    public function saveVersion(Request $request, Project $project, Building $building, Diagram $diagram): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('update', $diagram);

        $payload = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'schema_version' => ['nullable', 'string', 'max:16'],
            'document_json' => ['required', 'array'],
            'netlist_json' => ['nullable', 'array'],
            'bom_extract_json' => ['nullable', 'array'],
            'svg_snapshot' => ['nullable', 'string', 'max:5000000'],
            'change_note' => ['nullable', 'string', 'max:500'],
        ]);

        $version = $this->service->saveNewVersion($diagram, $payload, $request->user());

        return redirect()->route('projects.buildings.diagrams.show', [$project, $building, $diagram])
            ->with('success', "Version v{$version->version_number} sauvegardée avec succès.");
    }

    public function autoGenerate(Request $request, Project $project, Building $building, Diagram $diagram): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('update', $diagram);

        $version = $this->service->generateSingleLineFromStudies($diagram, $request->user());

        return redirect()->route('projects.buildings.diagrams.show', [$project, $building, $diagram])
            ->with('success', "Schéma unifilaire v{$version->version_number} auto-généré depuis les études du bâtiment.");
    }

    public function exportPdf(Request $request, Project $project, Building $building, Diagram $diagram): HttpResponse
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('view', $diagram);
        abort_unless($request->user()->can('reports.export'), 403);

        $verNum = $request->integer('version', $diagram->current_version_number);
        /** @var DiagramVersion $version */
        $version = $diagram->versions()->where('version_number', $verNum)->firstOrFail();

        $pdfBytes = $this->service->renderPdf($diagram, $version);
        $filename = sprintf('%s_%s_v%d.pdf', $building->code, str_replace(' ', '_', $diagram->title), $version->version_number);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function uploadUnderlay(Request $request, Project $project, Building $building, Diagram $diagram): JsonResponse
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('update', $diagram);

        $request->validate([
            'file' => ['required', 'file', 'mimes:png,jpg,jpeg,webp,svg', 'max:15360'],
        ]);

        $updated = $this->service->storeUnderlay($diagram, $request->file('file'), $request->user());

        return response()->json([
            'url' => route('projects.buildings.diagrams.underlay.show', [$project, $building, $updated]).'?t='.time(),
            'filename' => $updated->underlay_original_name,
            'mime' => $updated->underlay_mime_type,
        ]);
    }

    public function showUnderlay(Project $project, Building $building, Diagram $diagram): BinaryFileResponse
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('view', $diagram);

        abort_unless(
            $diagram->underlay_file_path && Storage::disk('local')->exists($diagram->underlay_file_path),
            404
        );

        return response()->file(Storage::disk('local')->path($diagram->underlay_file_path), [
            'Content-Type' => $diagram->underlay_mime_type ?: 'image/png',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    public function destroy(Project $project, Building $building, Diagram $diagram): RedirectResponse
    {
        abort_unless($building->project_id === $project->id && $diagram->building_id === $building->id, 404);
        $this->authorize('delete', $diagram);

        $diagram->delete();

        return redirect()->route('projects.buildings.diagrams.index', [$project, $building])
            ->with('success', 'Schéma archivé.');
    }
}
