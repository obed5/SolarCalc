<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Domains\Administration\Models\ActivityLog;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Services\DashboardService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(private readonly DashboardService $dashboard) {}

    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $projects = Project::query()->visibleToUser($user);

        $clients = Client::query();
        $logs = ActivityLog::query()->with('user:id,name');
        if (! $user->isSuperAdmin()) {
            $clients->where('organization_id', $user->organization_id);
            $logs->where('organization_id', $user->organization_id);
        }

        return Inertia::render('Dashboard/Index', [
            'stats' => [
                'clients_count' => $clients->count(),
                'projects_count' => (clone $projects)->count(),
                'active_projects_count' => (clone $projects)->whereIn('status', ['draft', 'in_study', 'quoted'])->count(),
                'buildings_count' => Building::query()->whereIn('project_id', (clone $projects)->select('id'))->count(),
            ],
            'sales' => $user->can('quotations.view') ? $this->dashboard->sales($user) : null,
            'todo' => $this->dashboard->todo($user),
            'recentProjects' => (clone $projects)
                ->with('client:id,name')
                ->withCount('buildings')
                ->latest('updated_at')
                ->limit(6)
                ->get(),
            // null = rôle sans accès au journal (le bloc n'est pas affiché)
            'recentActivities' => $user->can('activity_logs.view')
                ? $logs->latest('created_at')->latest('id')->limit(6)->get(['id', 'action', 'description', 'user_id', 'created_at'])
                : null,
        ]);
    }
}
