<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Domains\Administration\Models\ActivityLog;
use App\Domains\Administration\Models\NormProfile;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $orgId = $user->organization_id;

        $clientsQuery = Client::query();
        $projectsQuery = Project::query();
        $buildingsQuery = Building::query();
        $logsQuery = ActivityLog::query()->with('user:id,name');

        if (! $user->isSuperAdmin()) {
            $clientsQuery->where('organization_id', $orgId);
            $projectsQuery->where('organization_id', $orgId);
            $buildingsQuery->whereHas('project', fn ($q) => $q->where('organization_id', $orgId));
            $logsQuery->where('organization_id', $orgId);
        }

        $stats = [
            'clients_count' => (clone $clientsQuery)->count(),
            'projects_count' => (clone $projectsQuery)->count(),
            'active_projects_count' => (clone $projectsQuery)->whereIn('status', ['draft', 'in_study', 'quoted'])->count(),
            'buildings_count' => (clone $buildingsQuery)->count(),
            'norm_profiles_count' => NormProfile::visibleToOrganization($orgId)->where('is_active', true)->count(),
        ];

        $recentProjects = (clone $projectsQuery)
            ->with(['client:id,name', 'normProfile:id,code,name'])
            ->withCount('buildings')
            ->latest('updated_at')
            ->limit(6)
            ->get();

        $recentActivities = $logsQuery
            ->latest('created_at')
            ->limit(8)
            ->get(['id', 'action', 'description', 'user_id', 'created_at']);

        return Inertia::render('Dashboard/Index', [
            'stats' => $stats,
            'recentProjects' => $recentProjects,
            'recentActivities' => $recentActivities,
        ]);
    }
}
