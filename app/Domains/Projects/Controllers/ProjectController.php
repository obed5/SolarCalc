<?php

declare(strict_types=1);

namespace App\Domains\Projects\Controllers;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Requests\ProjectRequest;
use App\Domains\Projects\Services\ProjectService;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ProjectController extends Controller
{
    public function __construct(
        private readonly ProjectService $projectService,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Project::class);
        $user = $request->user();

        $query = Project::query()
            ->with(['client:id,name', 'normProfile:id,code,name'])
            ->withCount('buildings');

        if (! $user->isSuperAdmin()) {
            $query->forOrganization((int) $user->organization_id);
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('reference', 'like', "%{$search}%")
                    ->orWhere('city', 'like', "%{$search}%");
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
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
                ->get(['id', 'code', 'name', 'country_code', 'standard_reference']),
            'filters' => [
                'search' => $search,
                'status' => $status ?? '',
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
        ]);

        $clientsQuery = Client::query()->orderBy('name');
        if (! $user->isSuperAdmin()) {
            $clientsQuery->forOrganization((int) $user->organization_id);
        }

        return Inertia::render('Projects/Show', [
            'project' => $project,
            'clients' => $clientsQuery->get(['id', 'name']),
            'normProfiles' => NormProfile::visibleToOrganization($user->organization_id)
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'country_code', 'standard_reference']),
        ]);
    }

    public function update(ProjectRequest $request, Project $project): RedirectResponse
    {
        $this->authorize('update', $project);
        $this->projectService->update($project, $request->validated(), $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', 'Projet mis à jour.');
    }

    public function destroy(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('delete', $project);
        $this->projectService->delete($project, $request->user());

        return redirect()->route('projects.index')
            ->with('success', 'Projet archivé.');
    }
}
