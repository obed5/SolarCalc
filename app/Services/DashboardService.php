<?php

declare(strict_types=1);

namespace App\Services;

use App\Domains\Administration\Services\BackupService;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Services\EquipmentReadiness;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Invoicing\Models\InvoicePayment;
use App\Domains\LowVoltage\Services\LowVoltageStudyService;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Support\DemoData;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/** Indicateurs commerciaux et liste « À faire » du tableau de bord (lecture seule). */
class DashboardService
{
    /** Périodes proposées pour « Facturé et encaissé ». */
    public const PERIODS = [6, 12];

    /** Devis envoyé : prévenir avant la fin de validité, puis relancer après le dernier envoi. */
    private const EXPIRY_NOTICE_DAYS = 7;

    private const FOLLOW_UP_DAYS = 7;

    /** Étapes d'une affaire, dans l'ordre. */
    private const STAGES = ['Étude', 'Devis', 'Accord', 'Facture', 'Paiement'];

    private const TODO_LIMIT = 30;

    public function __construct(
        private readonly BackupService $backups,
        private readonly EquipmentReadiness $readiness,
    ) {}

    /** @return array<string, mixed> */
    public function sales(User $user, int $months, bool $withDemo): array
    {
        $byStatus = $this->scoped(Quotation::query(), $user, $withDemo)
            ->selectRaw('status, COUNT(*) as n, COALESCE(SUM(total_ttc_usd), 0) as total')
            ->groupBy('status')
            ->toBase()->get()->keyBy('status');
        $count = fn (string $status): int => (int) ($byStatus[$status]->n ?? 0);

        $approved = $count('approved');
        $answered = $approved + $count('rejected') + $count('expired');

        $invoices = $this->scoped(Invoice::query(), $user, $withDemo)->where('status', '!=', 'cancelled');
        $unpaid = (clone $invoices)->where('balance_usd', '>', 0);

        $monthly = $this->monthly($invoices, $months);

        return [
            'pending' => ['count' => $count('sent'), 'total_usd' => round((float) ($byStatus['sent']->total ?? 0), 2)],
            'outstanding' => [
                'count' => (clone $unpaid)->count(),
                'total_usd' => round((float) (clone $unpaid)->sum('balance_usd'), 2),
                'overdue_count' => (clone $unpaid)->whereDate('due_date', '<', today())->count(),
            ],
            'collected' => [
                'month_usd' => $monthly[$months - 1]['collected_usd'],
                'previous_month_usd' => $monthly[$months - 2]['collected_usd'],
            ],
            'acceptance' => [
                'approved' => $approved,
                'answered' => $answered,
                'rate_pct' => $answered > 0 ? (int) round($approved / $answered * 100) : null,
            ],
            'pipeline' => collect(Quotation::STATUSES)
                ->map(fn (string $s): array => [
                    'status' => $s,
                    'count' => $count($s),
                    'total_usd' => round((float) ($byStatus[$s]->total ?? 0), 2),
                ])->all(),
            'monthly' => $monthly,
            'activities' => $this->activities($user, $withDemo),
        ];
    }

    /** Projets non archivés et montant de leurs devis en cours ou validés, par métier. */
    private function activities(User $user, bool $withDemo): array
    {
        $projects = $this->projects($user, $withDemo)->whereNull('archived_at');
        $counts = (clone $projects)->toBase()->selectRaw('activity, COUNT(*) as n')->groupBy('activity')->pluck('n', 'activity');
        $activityOf = (clone $projects)->toBase()->pluck('activity', 'id');
        $quoted = $this->scoped(Quotation::query(), $user, $withDemo)
            ->whereIn('project_id', (clone $projects)->select('id'))
            ->whereIn('status', ['draft', 'sent', 'approved'])
            ->toBase()->get(['project_id', 'total_ttc_usd'])
            ->groupBy(fn (object $q): string => $activityOf[$q->project_id])->map->sum('total_ttc_usd');

        return array_map(fn (string $activity): array => [
            'activity' => $activity,
            'projects' => (int) ($counts[$activity] ?? 0),
            'quoted_usd' => round((float) ($quoted[$activity] ?? 0), 2),
        ], Project::ACTIVITIES);
    }

    /** Projets visibles par l'utilisateur, avec ou sans la démonstration. */
    public function projects(User $user, bool $withDemo): Builder
    {
        $query = Project::query()->visibleToUser($user);

        return $withDemo ? $query : DemoData::exclude($query);
    }

    /**
     * Où en est chaque affaire et ce qu'elle attend.
     *
     * @param  Collection<int, Project>  $projects
     * @return array<int, array{stages: array<int, string>, done: int, next: string, amount_usd: float|null}> par projet
     */
    public function progress(Collection $projects): array
    {
        $ids = $projects->pluck('id');
        $sized = CalculationRun::query()->whereIn('project_id', $ids)->where('is_current', true)
            ->whereIn('module_type', $this->sizingModules())->distinct()->pluck('project_id')->flip();
        $quotations = Quotation::query()->whereIn('project_id', $ids)->get(['id', 'project_id', 'status'])->groupBy('project_id');
        $invoices = Invoice::query()->whereIn('project_id', $ids)->where('status', '!=', 'cancelled')
            ->get(['id', 'project_id', 'quotation_id', 'balance_usd'])->groupBy('project_id');

        return $projects->mapWithKeys(function (Project $project) use ($sized, $quotations, $invoices): array {
            $quotes = $quotations->get($project->id, collect());
            $bills = $invoices->get($project->id, collect());
            $has = fn (string $status): bool => $quotes->contains('status', $status);
            $balance = round((float) $bills->sum('balance_usd'), 2);
            $billed = $bills->pluck('quotation_id');
            $toInvoice = $quotes->contains(fn (Quotation $q): bool => $q->status === 'approved' && ! $billed->contains($q->id));

            [$done, $next, $amount] = match (true) {
                $bills->isNotEmpty() && $balance > 0 => [4, 'Reste à encaisser', $balance],
                $toInvoice => [3, 'Facture à créer', null],
                $bills->isNotEmpty() => [5, 'Affaire soldée', null],
                $has('sent') => [2, 'Réponse du client attendue', null],
                $has('draft') => [2, 'Devis à envoyer', null],
                $quotes->isNotEmpty() => [2, $has('rejected') ? 'Devis refusé' : 'Devis périmé', null],
                $sized->has($project->id) => [1, 'Devis à préparer', null],
                default => [0, 'Étude à terminer', null],
            };

            return [$project->id => ['stages' => self::STAGES, 'done' => $done, 'next' => $next, 'amount_usd' => $amount]];
        })->all();
    }

    /** Études qui permettent de chiffrer une affaire. @return array<int, string> */
    private function sizingModules(): array
    {
        return ['pv_sizing', ...array_keys(LowVoltageStudyService::MATERIAL_MODULES)];
    }

    /**
     * Actions en attente, de la plus urgente à la moins urgente, limitées à ce que l'utilisateur peut faire.
     *
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function todo(User $user, bool $withDemo): array
    {
        $items = [];
        $add = function (int $priority, string $tone, string $label, string $title, string $detail, string $href, ?float $amount = null) use (&$items): void {
            $items[] = ['priority' => $priority, 'tone' => $tone, 'label' => $label, 'title' => $title, 'detail' => $detail, 'href' => $href, 'amount_usd' => $amount];
        };

        if ($user->can('backups.manage')) {
            $last = $this->backups->lastAutomatic();
            if ($last === null || $last->created_at->lt(now()->subHours(48))) {
                $add(1, 'warning', 'Sauvegarde en retard', 'Sauvegardes automatiques', $last
                    ? 'Dernière réussie le '.$last->created_at->format('d/m/Y')
                    : 'Aucune sauvegarde automatique réussie', route('admin.index', absolute: false));
            } elseif ($this->backups->copyFailed($last)) {
                $add(1, 'warning', 'Copie non faite', 'Sauvegardes automatiques', 'La copie sur l\'autre disque a échoué', route('admin.index', absolute: false));
            }
        }

        if ($user->can('quotations.manage')) {
            $this->addSales($user, $add, $withDemo);
        }

        if ($user->can('studies.run')) {
            $this->addProjects($user, $add, $withDemo);
        }

        if ($user->can('catalog.manage')) {
            $blocked = EquipmentItem::query()
                ->when(! $user->isSuperAdmin(), fn (Builder $q) => $q->visibleToOrganization($user->organization_id))
                ->whereIn('category', EquipmentReadiness::categories())
                ->get(['id', 'organization_id', 'category', 'specs_json'])
                ->filter(fn (EquipmentItem $item): bool => $this->readiness->assess($item)['status'] === EquipmentReadiness::BLOCKED
                    && $user->can('update', $item))
                ->count();
            if ($blocked > 0) {
                $add(8, 'warning', 'Fiches à compléter', 'Catalogue', $blocked > 1
                    ? "$blocked articles ne peuvent pas être dimensionnés"
                    : '1 article ne peut pas être dimensionné', route('catalog.index', ['sheet' => EquipmentReadiness::BLOCKED], false));
            }
        }

        usort($items, fn (array $a, array $b): int => $a['priority'] <=> $b['priority']);

        return [
            'items' => array_map(
                fn (array $i): array => array_diff_key($i, ['priority' => true]),
                array_slice($items, 0, self::TODO_LIMIT)
            ),
            'total' => count($items),
        ];
    }

    private function addSales(User $user, callable $add, bool $withDemo): void
    {
        $overdue = $this->scoped(Invoice::query(), $user, $withDemo)->with('client:id,name')
            ->where('status', '!=', 'cancelled')->where('balance_usd', '>', 0)
            ->whereDate('due_date', '<', today())->orderBy('due_date')->get();
        foreach ($overdue as $invoice) {
            $add(0, 'danger', 'Facture en retard', $invoice->reference,
                ($invoice->client?->name ?? 'Client').' · échue depuis '.$this->days($invoice->due_date),
                route('invoices.show', $invoice, false), $invoice->balance_usd);
        }

        $quotations = $this->scoped(Quotation::query(), $user, $withDemo)
            ->with('client:id,name')->whereHas('project')
            ->whereIn('status', ['draft', 'sent', 'approved'])
            ->withExists(['invoices' => fn (Builder $q) => $q->where('status', '!=', 'cancelled')])
            ->orderBy('updated_at')->get();
        foreach ($quotations as $quotation) {
            $client = $quotation->client?->name ?? 'Client';
            $href = route('quotations.show', $quotation, false);
            $amount = $quotation->total_ttc_usd;

            if ($quotation->status === 'draft') {
                $add(6, 'info', 'Devis à envoyer', $quotation->reference, "$client · brouillon", $href, $amount);
            } elseif ($quotation->status === 'approved') {
                if (! $quotation->invoices_exists) {
                    $add(5, 'success', 'Facture à créer', $quotation->reference, "$client · devis validé", $href, $amount);
                }
            } elseif ($quotation->valid_until !== null && $quotation->valid_until->lt(today())) {
                $add(2, 'warning', 'Devis périmé', $quotation->reference,
                    "$client · validité dépassée depuis ".$this->days($quotation->valid_until), $href, $amount);
            } elseif ($quotation->valid_until !== null && $quotation->valid_until->lte(today()->addDays(self::EXPIRY_NOTICE_DAYS))) {
                $add(3, 'warning', 'Client à relancer', $quotation->reference,
                    "$client · valable jusqu'au ".$quotation->valid_until->format('d/m/Y'), $href, $amount);
            } elseif (($quotation->sent_at ?? $quotation->updated_at)->lte(now()->subDays(self::FOLLOW_UP_DAYS))) {
                $add(4, 'accent', 'Client à relancer', $quotation->reference,
                    $client.($quotation->sent_at !== null
                        ? ' · dernier envoi il y a '.$this->days($quotation->sent_at)
                        : ' · sans mouvement depuis '.$this->days($quotation->updated_at)), $href, $amount);
            }
        }
    }

    private function addProjects(User $user, callable $add, bool $withDemo): void
    {
        $sized = CalculationRun::query()->whereIn('module_type', $this->sizingModules())->where('is_current', true)->select('project_id');
        $projects = $this->projects($user, $withDemo)->with('client:id,name')
            ->whereIn('status', ['draft', 'in_study'])
            ->whereNotIn('id', Quotation::query()->select('project_id'))
            ->withExists(['buildings as is_sized' => fn (Builder $q) => $q->whereIn('project_id', $sized)])
            ->latest('updated_at')->get();

        foreach ($projects as $project) {
            if ($project->is_sized && ! $user->can('quotations.manage')) {
                continue;
            }
            $add(7, 'neutral', $project->is_sized ? 'Devis à préparer' : 'Étude à terminer', $project->reference,
                $project->name.($project->client ? ' · '.$project->client->name : ''),
                route('projects.show', $project, false));
        }
    }

    /** @return array<int, array{month: string, invoiced_usd: float, collected_usd: float}> */
    private function monthly(Builder $invoices, int $months): array
    {
        $start = today()->startOfMonth()->subMonths($months - 1);
        $end = today()->endOfMonth();

        $invoiced = (clone $invoices)->whereBetween('issue_date', [$start, $end])->get(['issue_date', 'total_ttc_usd'])
            ->groupBy(fn (Invoice $i): string => $i->issue_date->format('Y-m'))->map->sum('total_ttc_usd');
        $collected = InvoicePayment::query()->whereIn('invoice_id', (clone $invoices)->select('id'))
            ->whereBetween('paid_at', [$start, $end])->get(['paid_at', 'amount_usd'])
            ->groupBy(fn (InvoicePayment $p): string => $p->paid_at->format('Y-m'))->map->sum('amount_usd');

        return array_map(function (int $offset) use ($start, $invoiced, $collected): array {
            $month = $start->copy()->addMonths($offset)->format('Y-m');

            return [
                'month' => $month,
                'invoiced_usd' => round((float) ($invoiced[$month] ?? 0), 2),
                'collected_usd' => round((float) ($collected[$month] ?? 0), 2),
            ];
        }, range(0, $months - 1));
    }

    private function days(Carbon $since): string
    {
        $days = (int) $since->copy()->startOfDay()->diffInDays(today());

        return $days <= 1 ? "$days jour" : "$days jours";
    }

    private function scoped(Builder $query, User $user, bool $withDemo): Builder
    {
        if (! $user->isSuperAdmin()) {
            $query->where('organization_id', (int) $user->organization_id);
        }

        return $withDemo ? $query : DemoData::exclude($query);
    }
}
