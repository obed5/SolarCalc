import React from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    Activity,
    ArrowRight,
    Building2,
    Calculator,
    FolderKanban,
    ShieldCheck,
    Users,
} from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, DemoBadge, EmptyState, KpiCard } from '@/components/ui/Primitives';
import type { ActivityLogItem, Project } from '@/types';
import { routeUrl } from '@/lib/ziggy';
import { formatDateTime, formatNumber, PROJECT_STATUS_META } from '@/lib/format';

interface DashboardProps {
    stats: {
        clients_count: number;
        projects_count: number;
        active_projects_count: number;
        buildings_count: number;
        norm_profiles_count: number;
    };
    recentProjects: Project[];
    recentActivities: ActivityLogItem[];
}

export default function DashboardIndex({ stats, recentProjects, recentActivities }: DashboardProps) {
    return (
        <AppLayout
            title="Tableau de bord"
            subtitle="Vue d'ensemble des études solaires et électriques de votre organisation"
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link href="/calculators">
                        <Button variant="secondary" size="sm">
                            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                            Calculateurs rapides
                        </Button>
                    </Link>
                    <Link href={routeUrl('projects.index')}>
                        <Button variant="primary" size="sm">
                            Accéder aux projets
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Tableau de bord" />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label="Clients"
                    value={formatNumber(stats.clients_count, 0)}
                    icon={Users}
                    tone="info"
                />
                <KpiCard
                    label="Projets actifs"
                    value={`${formatNumber(stats.active_projects_count, 0)} / ${formatNumber(stats.projects_count, 0)}`}
                    icon={FolderKanban}
                    tone="accent"
                />
                <KpiCard
                    label="Bâtiments suivis"
                    value={formatNumber(stats.buildings_count, 0)}
                    icon={Building2}
                    tone="success"
                />
                <KpiCard
                    label="Profils normatifs IEC"
                    value={formatNumber(stats.norm_profiles_count, 0)}
                    icon={ShieldCheck}
                    tone="primary"
                />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                    <div className="flex items-center justify-between border-b border-border bg-tech-grid px-5 py-3.5">
                        <div>
                            <h2 className="font-heading text-sm font-bold text-text">Projets récents</h2>
                            <p className="text-xs text-muted">Accès rapide aux études multi-bâtiments</p>
                        </div>
                        <Link href={routeUrl('projects.index')} className="text-xs font-semibold text-primary hover:underline">
                            Voir tout
                        </Link>
                    </div>
                    <div className="divide-y divide-border">
                        {recentProjects.length === 0 ? (
                            <div className="p-5">
                                <EmptyState
                                    icon={FolderKanban}
                                    title="Aucun projet enregistré"
                                    description="Créez votre premier projet solaire ou lancez un calcul électrique autonome."
                                    action={
                                        <Link href={routeUrl('projects.index')}>
                                            <Button size="sm">Créer un projet</Button>
                                        </Link>
                                    }
                                />
                            </div>
                        ) : (
                            recentProjects.map((project) => {
                                const st = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.draft;
                                return (
                                    <Link
                                        key={project.id}
                                        href={routeUrl('projects.show', project.id)}
                                        className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-bg"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs font-semibold text-primary">
                                                    {project.reference}
                                                </span>
                                                <span className="truncate text-sm font-medium text-text">
                                                    {project.name}
                                                </span>
                                                {project.is_demo && <DemoBadge />}
                                            </div>
                                            <div className="mt-0.5 text-xs text-muted">
                                                {project.client?.name} · {project.city ?? project.country} ·{' '}
                                                <span className="font-medium text-text tabular-nums">
                                                    {project.buildings_count ?? 0} bâtiment(s)
                                                </span>
                                            </div>
                                        </div>
                                        <Badge tone={st.tone}>{st.label}</Badge>
                                    </Link>
                                );
                            })
                        )}
                    </div>
                </Card>

                <Card>
                    <div className="flex items-center gap-2 border-b border-border bg-tech-grid px-5 py-3.5">
                        <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                        <h2 className="font-heading text-sm font-bold text-text">Journal récent</h2>
                    </div>
                    <div className="divide-y divide-border">
                        {recentActivities.length === 0 ? (
                            <div className="px-5 py-10 text-center text-xs text-muted">
                                Aucune action journalisée pour le moment.
                            </div>
                        ) : (
                            recentActivities.map((item) => (
                                <div key={item.id} className="px-5 py-3">
                                    <div className="text-xs font-medium text-text">{item.description}</div>
                                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-xs text-muted">
                                        <span>{item.user?.name ?? 'Système'}</span>
                                        <span className="font-mono text-[11px] tabular-nums">
                                            {formatDateTime(item.created_at)}
                                        </span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </Card>
            </div>
        </AppLayout>
    );
}
