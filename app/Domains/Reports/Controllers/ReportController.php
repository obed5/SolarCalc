<?php

declare(strict_types=1);

namespace App\Domains\Reports\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Reports\Models\Report;
use App\Domains\Reports\Services\ReportService;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportService $service,
    ) {}

    public function index(Request $request): Response
    {
        abort_unless($request->user()->can('reports.view'), 403);
        $user = $request->user();

        $reportsQuery = Report::query()->with(['project:id,reference,name', 'building:id,code,name', 'generator:id,name']);
        $projectsQuery = Project::query()->with(['buildings:id,project_id,code,name'])->orderByDesc('updated_at');
        $quotationsQuery = Quotation::query()->orderByDesc('updated_at');

        if (! $user->isSuperAdmin()) {
            $reportsQuery->where('organization_id', $user->organization_id);
            $projectsQuery->forOrganization((int) $user->organization_id);
            $quotationsQuery->forOrganization((int) $user->organization_id);
        }

        return Inertia::render('Reports/Index', [
            'reports' => $reportsQuery->latest('created_at')->paginate(15)->withQueryString(),
            'projects' => $projectsQuery->get(['id', 'reference', 'name']),
            'quotations' => $quotationsQuery->get(['id', 'project_id', 'reference', 'title']),
        ]);
    }

    public function generate(Request $request): RedirectResponse
    {
        abort_unless($request->user()->can('reports.export') && $request->user()->can('studies.run'), 403);

        $data = $request->validate([
            'project_id' => ['required', 'integer', 'exists:projects,id'],
            'building_id' => ['nullable', 'integer', 'exists:buildings,id'],
            'quotation_id' => ['nullable', 'integer', 'exists:quotations,id'],
            'report_type' => ['required', Rule::in(['full_study', 'energy_audit', 'electrical_note', 'quotation_only'])],
            'sections' => ['required', 'array', 'min:1'],
            'sections.*' => [Rule::in(['energy', 'solar', 'compatibility', 'simulation', 'electrical', 'rooms', 'low_voltage', 'diagrams', 'quotation', 'warnings'])],
        ]);

        $project = Project::findOrFail($data['project_id']);
        $this->authorize('view', $project);

        $building = ! empty($data['building_id'])
            ? Building::where('project_id', $project->id)->findOrFail($data['building_id'])
            : null;

        $quotation = ! empty($data['quotation_id'])
            ? Quotation::where('project_id', $project->id)->findOrFail($data['quotation_id'])
            : null;

        $report = $this->service->generateProjectPdf(
            project: $project,
            actor: $request->user(),
            reportType: $data['report_type'],
            sections: $data['sections'],
            building: $building,
            quotation: $quotation,
        );

        return redirect()->route('reports.index')
            ->with('success', 'Rapport PDF généré ('.round($report->file_size_bytes / 1024, 1).' Ko).');
    }

    public function download(Request $request, Report $report): BinaryFileResponse
    {
        abort_unless($request->user()->can('reports.export'), 403);
        abort_unless($request->user()->belongsToOrganization($report->organization_id), 403);
        abort_unless(Storage::disk('local')->exists($report->file_path), 404);

        // ?mode=inline : affichage dans le navigateur (voir / imprimer) ; sinon téléchargement.
        if ($request->query('mode') === 'inline') {
            return response()->file(Storage::disk('local')->path($report->file_path), [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'inline; filename="'.basename($report->file_path).'"',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return response()->download(
            Storage::disk('local')->path($report->file_path),
            basename($report->file_path),
            [
                'Content-Type' => 'application/pdf',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
