<?php

declare(strict_types=1);

namespace App\Domains\Projects\Controllers;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Models\ProjectVariant;
use App\Domains\Projects\Requests\ProjectRequest;
use App\Domains\Projects\Services\ProjectService;
use App\Domains\Reports\Services\SpreadsheetExportService;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;

class ProjectController extends Controller
{
    public function __construct(
        private readonly ProjectService $projectService,
        private readonly SpreadsheetExportService $spreadsheetExport,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Project::class);
        $user = $request->user();

        $query = Project::query()
            ->visibleToUser($user)
            ->with(['client:id,name', 'normProfile:id,code,name'])
            ->withCount('buildings');

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('reference', 'like', "%{$search}%")
                    ->orWhere('city', 'like', "%{$search}%");
            });
        }

        $status = (string) $request->input('status', '');
        if ($status !== '') {
            $query->where('status', $status);
        } elseif (! $request->boolean('show_archived')) {
            $query->whereNull('archived_at');
        }

        $activity = (string) $request->input('activity', '');
        if (in_array($activity, Project::ACTIVITIES, true)) {
            // Un projet mixte relève des deux métiers.
            $query->whereIn('activity', array_unique([$activity, 'mixed']));
        }

        $projects = $query->latest('updated_at')->paginate(12)->withQueryString();

        $clientsQuery = Client::query()->orderBy('name');
        if (! $user->isSuperAdmin()) {
            $clientsQuery->forOrganization((int) $user->organization_id);
        }

        return Inertia::render('Projects/Index', [
            'projects' => $projects,
            'clients' => $clientsQuery->get(['id', 'name']),
            'normProfiles' => NormProfile::visibleToOrganization($user->organization_id)
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'country_code', 'edition_version', 'standard_reference', 'applicability_scope', 'max_vdrop_dc_pct', 'max_vdrop_ac_lighting_pct', 'max_vdrop_ac_other_pct']),
            'filters' => [
                'search' => $search,
                'status' => $status,
                'activity' => $activity,
                'show_archived' => $request->boolean('show_archived'),
            ],
        ]);
    }

    public function store(ProjectRequest $request): RedirectResponse
    {
        $this->authorize('create', Project::class);
        $project = $this->projectService->create($request->validated(), $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', "Projet {$project->reference} créé.");
    }

    public function show(Request $request, Project $project): Response
    {
        $this->authorize('view', $project);
        $user = $request->user();

        $project->load([
            'client',
            'normProfile',
            'assignedEngineer:id,name,email',
            'buildings' => fn ($q) => $q->orderBy('code'),
            'variants' => fn ($q) => $q->latest('created_at'),
        ]);

        $recentRuns = CalculationRun::where('project_id', $project->id)
            ->with('building:id,code,name')
            ->latest('created_at')
            ->limit(25)
            ->get(['id', 'building_id', 'module_type', 'version_number', 'is_current', 'status', 'engine_version', 'summary_metrics_json', 'created_at']);

        $clientsQuery = Client::query()->orderBy('name');
        if (! $user->isSuperAdmin()) {
            $clientsQuery->forOrganization((int) $user->organization_id);
        }

        return Inertia::render('Projects/Show', [
            'project' => $project,
            'recentRuns' => $recentRuns,
            'clients' => $clientsQuery->get(['id', 'name']),
            'normProfiles' => NormProfile::visibleToOrganization($project->organization_id)
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'country_code', 'edition_version', 'standard_reference', 'applicability_scope', 'max_vdrop_dc_pct', 'max_vdrop_ac_lighting_pct', 'max_vdrop_ac_other_pct']),
        ]);
    }

    public function update(ProjectRequest $request, Project $project): RedirectResponse
    {
        $this->authorize('update', $project);
        $this->projectService->update($project, $request->validated(), $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', 'Projet mis à jour.');
    }

    public function duplicate(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('view', $project);
        $this->authorize('create', Project::class);

        $copy = $this->projectService->duplicate($project, $request->user());

        return redirect()->route('projects.show', $copy)
            ->with('success', "Projet dupliqué sous la référence {$copy->reference}.");
    }

    public function archive(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('update', $project);
        $this->projectService->archive($project, $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', "Projet {$project->reference} archivé (restaurable à tout moment).");
    }

    public function restore(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('update', $project);
        $this->projectService->restore($project, $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', "Projet {$project->reference} restauré.");
    }

    public function storeVariant(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('update', $project);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:1000'],
            'building_id' => ['nullable', 'integer'],
            'is_baseline' => ['nullable', 'boolean'],
        ]);

        $building = ! empty($data['building_id'])
            ? Building::where('project_id', $project->id)->findOrFail($data['building_id'])
            : null;

        $variant = $this->projectService->createVariantSnapshot($project, $building, $data, $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', "Variante {$variant->code} ({$variant->name}) enregistrée pour comparaison.");
    }

    public function destroyVariant(Project $project, ProjectVariant $variant): RedirectResponse
    {
        abort_unless($variant->project_id === $project->id, 404);
        $this->authorize('update', $project);
        $variant->delete();

        return redirect()->route('projects.show', $project)
            ->with('success', 'Variante supprimée.');
    }

    public function exportExcel(Request $request, Project $project): HttpResponse
    {
        $this->authorize('view', $project);
        abort_unless($request->user()->can('reports.export'), 403);

        $xml = $this->spreadsheetExport->exportProjectExcelXml($project);
        $safeRef = preg_replace('/[^A-Za-z0-9_\-.]/', '_', $project->reference) ?: 'projet';

        return response($xml, 200, [
            'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.preg_replace('/[^A-Za-z0-9]+/', '_', (string) config('app.name')).'_'.$safeRef.'.xls"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function destroy(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('delete', $project);
        $this->projectService->delete($project, $request->user());

        return redirect()->route('projects.index')
            ->with('success', 'Projet archivé.');
    }
}
