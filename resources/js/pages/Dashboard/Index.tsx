import React from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowRight,
    CheckCircle2,
    Clock,
    FileText,
    FolderKanban,
    Zap,
} from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, DemoBadge, EmptyState, KpiCard } from '@/components/ui/Primitives';
import { MonthlySalesChart, type MonthlySales } from '@/components/domain/MonthlySalesChart';
import type { ActivityLogItem, SharedPageProps, Project } from '@/types';
import { routeUrl } from '@/lib/ziggy';
import {
    formatDateTime,
    formatMoney,
    formatNumber,
    PROJECT_STATUS_META,
    QUOTATION_STATUS_META,
    type SemanticTone,
} from '@/lib/format';

interface SalesSummary {
    pending: { count: number; total_usd: number };
    outstanding: { count: number; total_usd: number; overdue_count: number };
    collected: { month_usd: number; previous_month_usd: number };
    acceptance: { approved: number; answered: number; rate_pct: number | null };
    pipeline: { status: string; count: number; total_usd: number }[];
    monthly: MonthlySales[];
    includes_demo: boolean;
}

interface TodoItem {
    tone: SemanticTone;
    label: string;
    title: string;
    detail: string;
    href: string;
    amount_usd: number | null;
}

interface DashboardProps {
    stats: {
        clients_count: number;
        projects_count: number;
        active_projects_count: number;
        buildings_count: number;
    };
    sales: SalesSummary | null;
    todo: { items: TodoItem[]; total: number };
    recentProjects: Project[];
    recentActivities: ActivityLogItem[] | null;
}

const plural = (n: number, one: string, many: string) => `${formatNumber(n, 0)} ${n > 1 ? many : one}`;

function CardHeader({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-3 border-b border-border bg-tech-grid px-5 py-3.5">
            <div>
                <h2 className="font-heading text-sm font-bold text-text">{title}</h2>
                {hint && <p className="text-xs text-muted">{hint}</p>}
            </div>
            {action}
        </div>
    );
}

export default function DashboardIndex({ stats, sales, todo, recentProjects, recentActivities }: DashboardProps) {
    const permissions = usePage<SharedPageProps>().props.auth.user?.permissions ?? [];
    const canSize = ['studies.run', 'projects.create', 'quotations.manage'].every((p) => permissions.includes(p));

    return (
        <AppLayout
            title="Tableau de bord"
            subtitle={[
                plural(stats.clients_count, 'client', 'clients'),
                `${plural(stats.active_projects_count, 'projet actif', 'projets actifs')} sur ${formatNumber(stats.projects_count, 0)}`,
                plural(stats.buildings_count, 'bâtiment', 'bâtiments'),
            ].join(' · ')}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link href={routeUrl('projects.index')}>
                        <Button variant={canSize ? 'secondary' : 'primary'} size="sm">
                            <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                            Projets
                        </Button>
                    </Link>
                    {canSize && (
                        <Link href="/quick-sizing">
                            <Button variant="primary" size="sm">
                                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                                Nouveau dimensionnement
                            </Button>
                        </Link>
                    )}
                </div>
            }
        >
            <Head title="Tableau de bord" />

            {sales && (
                <>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                        <KpiCard
                            label="Devis en attente"
                            value={formatNumber(sales.pending.total_usd, 0)}
                            unit="USD"
                            sublabel={
                                sales.pending.count > 0
                                    ? `${plural(sales.pending.count, 'devis envoyé', 'devis envoyés')}, réponse attendue`
                                    : 'Aucun devis en attente de réponse'
                            }
                            icon={Clock}
                            tone="info"
                        />
                        <KpiCard
                            label="Reste à encaisser"
                            value={formatNumber(sales.outstanding.total_usd, 0)}
                            unit="USD"
                            sublabel={`${plural(sales.outstanding.count, 'facture ouverte', 'factures ouvertes')}, ${
                                sales.outstanding.overdue_count > 0 ? `${sales.outstanding.overdue_count} en retard` : 'aucune en retard'
                            }`}
                            icon={FileText}
                            tone={sales.outstanding.overdue_count > 0 ? 'danger' : 'accent'}
                        />
                        <KpiCard
                            label="Encaissé ce mois"
                            value={formatNumber(sales.collected.month_usd, 0)}
                            unit="USD"
                            sublabel={`Mois précédent : ${formatNumber(sales.collected.previous_month_usd, 0)} USD`}
                            icon={CheckCircle2}
                            tone="success"
                        />
                        <KpiCard
                            label="Devis acceptés"
                            value={sales.acceptance.rate_pct ?? '—'}
                            unit={sales.acceptance.rate_pct === null ? undefined : '%'}
                            sublabel={
                                sales.acceptance.answered > 0
                                    ? `${sales.acceptance.approved} sur ${plural(sales.acceptance.answered, 'devis clos', 'devis clos')}`
                                    : 'Aucune réponse client pour le moment'
                            }
                            icon={Activity}
                            tone="primary"
                        />
                    </div>
                    {sales.includes_demo && (
                        <p className="mt-2 text-xs text-muted">Ces montants comprennent les devis des projets de démonstration.</p>
                    )}
                </>
            )}

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card className="min-w-0 lg:col-span-2">
                    <CardHeader
                        title="À faire"
                        hint={
                            todo.total > todo.items.length
                                ? `Les ${todo.items.length} plus urgentes sur ${todo.total}`
                                : 'De la plus urgente à la moins urgente'
                        }
                    />
                    {todo.items.length === 0 ? (
                        <div className="p-5">
                            <EmptyState icon={CheckCircle2} title="Rien en attente" description="Aucune action ne vous attend pour le moment." />
                        </div>
                    ) : (
                        <ul className="divide-y divide-border">
                            {todo.items.map((item) => (
                                <li key={`${item.label}-${item.href}`}>
                                    <Link
                                        href={item.href}
                                        className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 transition hover:bg-bg sm:flex-nowrap"
                                    >
                                        <span className="w-full shrink-0 sm:w-40">
                                            <Badge tone={item.tone}>{item.label}</Badge>
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-mono text-xs font-semibold text-primary">{item.title}</span>
                                            <span className="block truncate text-xs text-muted">{item.detail}</span>
                                        </span>
                                        {item.amount_usd !== null && (
                                            <span className="shrink-0 text-sm font-semibold text-text tabular-nums">
                                                {formatMoney(item.amount_usd)}
                                            </span>
                                        )}
                                        <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-muted sm:block" aria-hidden="true" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>

                {sales && (
                    <Card className="min-w-0 self-start">
                        <CardHeader
                            title="Devis par état"
                            action={
                                <Link href={routeUrl('quotations.index')} className="text-xs font-semibold text-primary hover:underline">
                                    Voir tout
                                </Link>
                            }
                        />
                        <ul className="divide-y divide-border">
                            {sales.pipeline.map((row) => {
                                const meta = QUOTATION_STATUS_META[row.status] ?? QUOTATION_STATUS_META.draft;
                                return (
                                    <li key={row.status} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                                        <span className="flex items-center gap-2">
                                            <span className="w-6 text-right font-heading font-extrabold text-text tabular-nums">{row.count}</span>
                                            <Badge tone={meta.tone}>{meta.label}</Badge>
                                        </span>
                                        <span className="text-text tabular-nums">{formatMoney(row.total_usd)}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    </Card>
                )}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <div className="min-w-0 space-y-6 lg:col-span-2">
                    {sales && (
                        <Card className="min-w-0">
                            <CardHeader
                                title="Facturé et encaissé"
                                hint="Six derniers mois, en USD"
                                action={
                                    <Link href={routeUrl('invoices.index')} className="text-xs font-semibold text-primary hover:underline">
                                        Voir les factures
                                    </Link>
                                }
                            />
                            <MonthlySalesChart data={sales.monthly} />
                        </Card>
                    )}

                    {recentActivities && (
                        <Card>
                            <CardHeader title="Journal récent" />
                            {recentActivities.length === 0 ? (
                                <p className="px-5 py-10 text-center text-xs text-muted">Aucune action journalisée pour le moment.</p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {recentActivities.map((item) => (
                                        <li key={item.id} className="flex flex-col gap-1 px-5 py-2.5 text-xs sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                                            <span className="min-w-0 break-words text-text">{item.description}</span>
                                            <span className="shrink-0 text-muted">
                                                {item.user?.name ?? 'Système'} ·{' '}
                                                <span className="font-mono text-[11px] tabular-nums">{formatDateTime(item.created_at)}</span>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    )}
                </div>

                <Card className="min-w-0 self-start">
                    <CardHeader
                        title="Projets récents"
                        action={
                            <Link href={routeUrl('projects.index')} className="text-xs font-semibold text-primary hover:underline">
                                Voir tout
                            </Link>
                        }
                    />
                    {recentProjects.length === 0 ? (
                        <div className="p-5">
                            <EmptyState
                                icon={FolderKanban}
                                title="Aucun projet enregistré"
                                description="Créez votre premier projet solaire ou lancez un dimensionnement rapide."
                                action={
                                    <Link href={routeUrl('projects.index')}>
                                        <Button size="sm">Voir les projets</Button>
                                    </Link>
                                }
                            />
                        </div>
                    ) : (
                        <div className="divide-y divide-border">
                            {recentProjects.map((project) => {
                                const st = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.draft;
                                return (
                                    <Link
                                        key={project.id}
                                        href={routeUrl('projects.show', project.id)}
                                        className="block px-5 py-3 transition hover:bg-bg"
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-xs font-semibold text-primary">{project.reference}</span>
                                            <span className="flex items-center gap-1.5">
                                                {project.is_demo && <DemoBadge />}
                                                <Badge tone={st.tone}>{st.label}</Badge>
                                            </span>
                                        </span>
                                        <span className="mt-1 block truncate text-sm font-medium text-text">{project.name}</span>
                                        <span className="block truncate text-xs text-muted">
                                            {project.client?.name} · {project.city ?? project.country} ·{' '}
                                            {plural(project.buildings_count ?? 0, 'bâtiment', 'bâtiments')}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    )}
                </Card>
            </div>
        </AppLayout>
    );
}
