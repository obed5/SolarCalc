<?php

declare(strict_types=1);

namespace App\Domains\Buildings\Controllers;

use App\Domains\Buildings\Models\Building;
use App\Domains\Buildings\Requests\BuildingRequest;
use App\Domains\Buildings\Services\BuildingService;
use App\Domains\Projects\Models\Project;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class BuildingController extends Controller
{
    public function __construct(
        private readonly BuildingService $buildingService,
    ) {}

    public function store(BuildingRequest $request, Project $project): RedirectResponse
    {
        $this->authorize('create', [Building::class, $project]);
        $building = $this->buildingService->create($project, $request->validated(), $request->user());

        return redirect()->route('projects.buildings.show', [$project, $building])
            ->with('success', "Bâtiment {$building->code} ajouté au projet.");
    }

    public function show(Project $project, Building $building): Response
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('view', $building);

        $project->load(['client:id,name', 'normProfile']);

        return Inertia::render('Buildings/Show', [
            'project' => $project,
            'building' => $building,
        ]);
    }

    public function update(BuildingRequest $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('update', $building);

        $this->buildingService->update($building, $request->validated(), $request->user());

        return redirect()->route('projects.buildings.show', [$project, $building])
            ->with('success', 'Paramètres du bâtiment mis à jour.');
    }

    public function destroy(Request $request, Project $project, Building $building): RedirectResponse
    {
        abort_unless($building->project_id === $project->id, 404);
        $this->authorize('delete', $building);

        $this->buildingService->delete($building, $request->user());

        return redirect()->route('projects.show', $project)
            ->with('success', 'Bâtiment archivé.');
    }
}
