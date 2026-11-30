import React from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    ArrowRight,
    BatteryCharging,
    Cable,
    CheckCircle2,
    Cpu,
    DraftingCompass,
    Home,
    Sun,
    Trash2,
    Zap,
} from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import type { Building, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface BuildingShowProps {
    project: Project;
    building: Building;
}

export default function BuildingShow({ project, building }: BuildingShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const deleteBuilding = () => {
        if (!window.confirm(`Archiver le bâtiment ${building.code} (${building.name}) ?`)) return;
        router.delete(routeUrl('projects.buildings.destroy', [project.id, building.id]));
    };

    const engineeringModules = [
        {
            title: 'Bilan énergétique',
            desc: 'Appareils, puissances, facteurs ku/ks et profil horaire 24 h',
            icon: Zap,
            href: routeUrl('projects.buildings.energy.show', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Dimensionnement PV',
            desc: 'HSP, PR détaillé, nombre de panneaux, orientation et pertes',
            icon: Sun,
            href: routeUrl('projects.buildings.solar.show', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Batteries & BMS',
            desc: 'Autonomie, DoD, tension bus, courants charge/décharge',
            icon: BatteryCharging,
            href: routeUrl('projects.buildings.solar.show', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Onduleurs & Compatibilité',
            desc: 'Strings, Voc à froid, MPPT à chaud, limites onduleur/BMS',
            icon: CheckCircle2,
            href: routeUrl('projects.buildings.solar.show', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Calculs électriques IEC',
            desc: 'Sections, ampacité, chute de tension, protections, Icc, terre, phases',
            icon: Cable,
            href: routeUrl('projects.buildings.electrical.show', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Éditeur de schémas',
            desc: 'Unifilaire, multifilaire, PV, commande, export SVG / PDF / DXF',
            icon: DraftingCompass,
            href: routeUrl('projects.buildings.diagrams.index', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Plan architectural',
            desc: 'Murs, pièces, portes, fenêtres, prises, luminaires et tableaux',
            icon: Home,
            href: routeUrl('projects.buildings.diagrams.index', [project.id, building.id]),
            status: 'Actif',
        },
        {
            title: 'Simulation horaire',
            desc: 'Production, consommation, SOC batterie, autonomie et ENS',
            icon: Activity,
            href: routeUrl('projects.buildings.simulation.show', [project.id, building.id]),
            status: 'Actif',
        },
    ];

    return (
        <AppLayout
            title={`${building.code} — ${building.name}`}
            subtitle={`Projet ${project.reference} · ${project.client?.name ?? ''}`}
            actions={
                <div className="flex items-center gap-2">
                    <Link href={routeUrl('projects.show', project.id)}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Retour au projet
                        </Button>
                    </Link>
                    {hasPermission(perms, 'buildings.delete') && (
                        <Button variant="ghost" size="sm" onClick={deleteBuilding} className="text-rose-600">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={`${building.code} — ${building.name}`} />

            <Card className="p-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <div className="text-xs text-slate-500">Architecture</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 uppercase">
                            {building.system_type.replace('_', '-')}
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-slate-500">Distribution électrique</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                            {building.phase_type === 'three_phase' ? 'Triphasé' : 'Monophasé'} ·{' '}
                            {building.nominal_voltage_v} V · {building.frequency_hz} Hz
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-slate-500">Schéma de liaison à la terre</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                            {building.earthing_system}
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-slate-500">Géométrie toiture / ombrage</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                            {building.roof_area_m2 ? `${building.roof_area_m2} m²` : 'Surface N/C'} · Tilt{' '}
                            {building.roof_tilt_deg ?? '—'}° · Ombrage {building.shading_loss_pct}%
                        </div>
                    </div>
                </div>
            </Card>

            <div className="mt-6">
                <div className="mb-3 flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-amber-600" />
                    <h2 className="text-base font-semibold text-slate-900">
                        Modules d&apos;ingénierie du bâtiment
                    </h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {engineeringModules.map((mod) => {
                        const Icon = mod.icon;
                        const active = Boolean(mod.href);
                        return (
                            <Card
                                key={mod.title}
                                className={`flex flex-col justify-between p-4 transition ${
                                    active ? 'hover:border-amber-400 hover:shadow-sm' : 'opacity-75'
                                }`}
                            >
                                <div>
                                    <div className="flex items-center justify-between">
                                        <span
                                            className={`rounded-lg p-2 ${
                                                active ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'
                                            }`}
                                        >
                                            <Icon className="h-4 w-4" />
                                        </span>
                                        <Badge tone={active ? 'emerald' : 'slate'}>{mod.status}</Badge>
                                    </div>
                                    <h3 className="mt-3 text-sm font-semibold text-slate-900">{mod.title}</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{mod.desc}</p>
                                </div>
                                <div className="mt-4">
                                    {mod.href ? (
                                        <Link
                                            href={mod.href}
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
                                        >
                                            Ouvrir le module
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    ) : (
                                        <span className="text-[11px] font-medium text-slate-400">
                                            Planifié ({mod.status})
                                        </span>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            </div>
        </AppLayout>
    );
}
