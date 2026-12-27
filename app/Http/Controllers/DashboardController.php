<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Domains\Administration\Models\ActivityLog;
use App\Domains\Buildings\Models\Building;
use App\Domains\Projects\Models\Client;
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
        $session = $request->session();

        // Affichage retenu pour la session : revenir à l'accueil garde le même choix.
        if (in_array($request->integer('months'), DashboardService::PERIODS, true)) {
            $session->put('dashboard.months', $request->integer('months'));
        }
        if ($request->has('demo')) {
            $session->put('dashboard.demo', $request->boolean('demo'));
        }
        $months = (int) $session->get('dashboard.months', DashboardService::PERIODS[0]);

        $total = $this->dashboard->projects($user, true)->count();
        $real = $this->dashboard->projects($user, false)->count();
        // Sans aucune affaire réelle, la démonstration reste affichée.
        $withDemo = $real === 0 || (bool) $session->get('dashboard.demo', false);
        $projects = $this->dashboard->projects($user, $withDemo);

        $clients = Client::query()->when(! $withDemo, fn ($q) => $q->where('is_demo', false));
        $logs = ActivityLog::query()->with('user:id,name');
        if (! $user->isSuperAdmin()) {
            $clients->where('organization_id', $user->organization_id);
            $logs->where('organization_id', $user->organization_id);
        }

        $canSell = $user->can('quotations.view');
        $recent = (clone $projects)->whereNull('archived_at')
            ->with('client:id,name')->withCount('buildings')
            ->latest('updated_at')->limit(6)->get();

        return Inertia::render('Dashboard/Index', [
            'view' => [
                'months' => $months,
                'periods' => DashboardService::PERIODS,
                'demo_projects' => $total - $real,
                'with_demo' => $withDemo,
                'can_hide_demo' => $real > 0,
            ],
            'stats' => [
                'clients_count' => $clients->count(),
                'projects_count' => (clone $projects)->count(),
                'active_projects_count' => (clone $projects)->whereIn('status', ['draft', 'in_study', 'quoted'])->count(),
                'buildings_count' => Building::query()->whereIn('project_id', (clone $projects)->select('id'))->count(),
            ],
            'sales' => $canSell ? $this->dashboard->sales($user, $months, $withDemo) : null,
            'todo' => $this->dashboard->todo($user, $withDemo),
            'recentProjects' => $recent,
            // null = rôle sans accès aux devis
            'progress' => $canSell ? $this->dashboard->progress($recent) : null,
            // null = rôle sans accès au journal (le bloc n'est pas affiché)
            'recentActivities' => $user->can('activity_logs.view')
                ? $logs->latest('created_at')->latest('id')->limit(6)->get(['id', 'action', 'description', 'user_id', 'created_at'])
                : null,
        ]);
    }
}
