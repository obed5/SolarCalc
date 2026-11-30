import React from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    Activity,
    ArrowRight,
    Building2,
    FolderKanban,
    ShieldCheck,
    Users,
} from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, DemoBadge } from '@/components/ui/Primitives';
import type { ActivityLogItem, Project } from '@/types';
import { routeUrl } from '@/lib/ziggy';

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

const statusMap: Record<string, { label: string; tone: 'slate' | 'blue' | 'amber' | 'emerald' }> = {
    draft: { label: 'Brouillon', tone: 'slate' },
    in_study: { label: 'En étude', tone: 'blue' },
    quoted: { label: 'Devis émis', tone: 'amber' },
    approved: { label: 'Validé', tone: 'emerald' },
    archived: { label: 'Archivé', tone: 'slate' },
};

export default function DashboardIndex({ stats, recentProjects, recentActivities }: DashboardProps) {
    const kpis = [
        { label: 'Clients', value: stats.clients_count, icon: Users, color: 'text-sky-600 bg-sky-50' },
        { label: 'Projets actifs', value: `${stats.active_projects_count} / ${stats.projects_count}`, icon: FolderKanban, color: 'text-amber-600 bg-amber-50' },
        { label: 'Bâtiments suivis', value: stats.buildings_count, icon: Building2, color: 'text-emerald-600 bg-emerald-50' },
        { label: 'Profils normatifs IEC', value: stats.norm_profiles_count, icon: ShieldCheck, color: 'text-violet-600 bg-violet-50' },
    ];

    return (
        <AppLayout
            title="Tableau de bord"
            subtitle="Vue d'ensemble des études solaires et électriques de votre organisation"
            actions={
                <Link href={routeUrl('projects.index')}>
                    <Button variant="accent" size="sm">
                        Accéder aux projets
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                </Link>
            }
        >
            <Head title="Tableau de bord" />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {kpis.map((kpi) => {
                    const Icon = kpi.icon;
                    return (
                        <Card key={kpi.label} className="p-5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                                <span className={`rounded-lg p-2 ${kpi.color}`}>
                                    <Icon className="h-4 w-4" />
                                </span>
                            </div>
                            <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                                {kpi.value}
                            </div>
                        </Card>
                    );
                })}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">Projets récents</h2>
                            <p className="text-xs text-slate-500">Accès rapide aux études multi-bâtiments</p>
                        </div>
                        <Link href={routeUrl('projects.index')} className="text-xs font-medium text-amber-700 hover:underline">
                            Voir tout
                        </Link>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {recentProjects.length === 0 ? (
                            <div className="px-5 py-10 text-center text-sm text-slate-500">
                                Aucun projet enregistré pour l&apos;instant.
                            </div>
                        ) : (
                            recentProjects.map((project) => {
                                const st = statusMap[project.status] ?? statusMap.draft;
                                return (
                                    <Link
                                        key={project.id}
                                        href={routeUrl('projects.show', project.id)}
                                        className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-xs font-semibold text-amber-700">
                                                    {project.reference}
                                                </span>
                                                <span className="truncate text-sm font-medium text-slate-900">
                                                    {project.name}
                                                </span>
                                                {project.is_demo && <DemoBadge />}
                                            </div>
                                            <div className="mt-0.5 text-xs text-slate-500">
                                                {project.client?.name} · {project.city ?? project.country} ·{' '}
                                                <span className="font-medium text-slate-700">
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
                    <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                        <Activity className="h-4 w-4 text-slate-500" />
                        <h2 className="text-sm font-semibold text-slate-900">Journal récent</h2>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {recentActivities.length === 0 ? (
                            <div className="px-5 py-10 text-center text-xs text-slate-500">
                                Aucune action journalisée pour le moment.
                            </div>
                        ) : (
                            recentActivities.map((item) => (
                                <div key={item.id} className="px-5 py-3">
                                    <div className="text-xs font-medium text-slate-800">{item.description}</div>
                                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                                        <span>{item.user?.name ?? 'Système'}</span>
                                        <span className="font-mono">{item.action}</span>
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
