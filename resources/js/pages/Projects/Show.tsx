import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Archive,
    ArrowLeft,
    Building2,
    Copy,
    Download,
    GitCompare,
    History,
    MapPin,
    Pencil,
    Plus,
    RotateCcw,
    ShieldCheck,
    Sun,
    Trash2,
} from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { CityField, countryOfCity } from '@/components/ui/CityField';
import { CitySolarNote } from '@/components/domain/CitySolarNote';
import { changeHsp } from '@/lib/citySolar';
import { EarthingOptions, Term } from '@/components/ui/Term';
import { TERMS, earthingDescription, describeOption, normProfileDescription } from '@/lib/glossary';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    DemoBadge,
    EmptyState,
    InputField,
    Modal,
    SelectField,
    TextareaField,
} from '@/components/ui/Primitives';
import type { NormProfile, Project, ProjectActivity, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import {
    formatDateTime,
    formatNumber,
    MODULE_LABELS,
    PHASE_TYPE_LABELS,
    PROJECT_ACTIVITY_LABELS,
    PROJECT_STATUS_META,
    RUN_STATUS_META,
    SYSTEM_TYPE_LABELS,
} from '@/lib/format';

interface RecentRunRow {
    id: number;
    building_id: number;
    module_type: string;
    version_number: number;
    is_current: boolean;
    status: string;
    engine_version: string;
    summary_metrics_json: Record<string, unknown> | null;
    created_at: string;
    building?: { id: number; code: string; name: string } | null;
}

interface ProjectShowProps {
    project: Project;
    recentRuns?: RecentRunRow[];
    clients: Array<{ id: number; name: string }>;
    normProfiles: NormProfile[];
}

const SOLAR_FIELDS = {
    hsp: 'site_hsp_annual',
    monthly: 'site_hsp_monthly_json',
    source: 'solar_data_source',
    tempMin: 'site_temp_min_c',
    tempMax: 'site_temp_max_c',
    latitude: 'latitude',
    longitude: 'longitude',
    altitude: 'altitude_m',
} as const;

export default function ProjectShow({ project, recentRuns = [], clients, normProfiles }: ProjectShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [buildingModalOpen, setBuildingModalOpen] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [variantModalOpen, setVariantModalOpen] = useState(false);
    const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);

    const editForm = useForm({
        client_id: String(project.client_id),
        norm_profile_id: project.norm_profile_id ? String(project.norm_profile_id) : '',
        name: project.name,
        description: project.description ?? '',
        status: project.status,
        activity: project.activity,
        visibility: project.visibility ?? 'organization',
        country: project.country,
        city: project.city ?? '',
        address: project.address ?? '',
        latitude: project.latitude !== null ? String(project.latitude) : '',
        longitude: project.longitude !== null ? String(project.longitude) : '',
        altitude_m: project.altitude_m !== null ? String(project.altitude_m) : '',
        site_hsp_annual: project.site_hsp_annual !== null ? String(project.site_hsp_annual) : '',
        site_hsp_monthly_json: project.site_hsp_monthly_json ?? ('' as number[] | ''),
        site_temp_min_c: project.site_temp_min_c !== null ? String(project.site_temp_min_c) : '',
        site_temp_max_c: project.site_temp_max_c !== null ? String(project.site_temp_max_c) : '',
        solar_data_source: project.solar_data_source ?? '',
    });

    const bldForm = useForm({
        code: '',
        name: '',
        usage_type: 'commercial',
        system_type: 'hybrid',
        phase_type: 'three_phase',
        nominal_voltage_v: '400',
        frequency_hz: '50',
        earthing_system: 'TT',
        roof_area_m2: '',
        roof_azimuth_deg: '0',
        roof_tilt_deg: '12',
        shading_loss_pct: '0',
        notes: '',
    });

    const variantForm = useForm({
        name: '',
        description: '',
        building_id: project.buildings?.[0]?.id ? String(project.buildings[0].id) : '',
    });

    const submitEdit = (e: React.FormEvent) => {
        e.preventDefault();
        editForm.put(routeUrl('projects.update', project.id), {
            onSuccess: () => setEditModalOpen(false),
        });
    };

    const submitBuilding = (e: React.FormEvent) => {
        e.preventDefault();
        bldForm.post(routeUrl('projects.buildings.store', project.id), {
            onSuccess: () => {
                setBuildingModalOpen(false);
                bldForm.reset();
            },
        });
    };

    const submitVariant = (e: React.FormEvent) => {
        e.preventDefault();
        variantForm.post(routeUrl('projects.variants.store', project.id), {
            onSuccess: () => {
                setVariantModalOpen(false);
                variantForm.reset();
            },
        });
    };

    const lowVoltageOnly = project.activity === 'low_voltage';
    const isArchived = Boolean(project.archived_at) || project.status === 'archived';
    const st = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.draft;
    const variants = project.variants ?? [];

    return (
        <AppLayout
            title={`${project.reference} — ${project.name}`}
            subtitle={`Client : ${project.client?.name ?? '—'} · ${[project.city, project.country].filter(Boolean).join(', ')}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {project.activity !== 'energy' && (
                        <Badge tone="accent">{lowVoltageOnly ? 'Courants faibles' : 'Énergie + courants faibles'}</Badge>
                    )}
                    {project.is_demo && <DemoBadge />}
                    <a href={routeUrl('projects.export.excel', project.id)}>
                        <Button variant="secondary" size="sm">
                            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Excel
                        </Button>
                    </a>
                    {hasPermission(perms, 'projects.create') && (
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => router.post(routeUrl('projects.duplicate', project.id))}
                        >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Dupliquer
                        </Button>
                    )}
                    {hasPermission(perms, 'projects.update') && (
                        <Button variant="secondary" size="sm" onClick={() => setEditModalOpen(true)}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Modifier
                        </Button>
                    )}
                    {hasPermission(perms, 'buildings.create') && !isArchived && (
                        <Button variant="primary" size="sm" onClick={() => setBuildingModalOpen(true)}>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Bâtiment
                        </Button>
                    )}
                    {hasPermission(perms, 'projects.update') &&
                        (isArchived ? (
                            <Button
                                variant="accent"
                                size="sm"
                                onClick={() => router.post(routeUrl('projects.restore', project.id))}
                            >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restaurer
                            </Button>
                        ) : (
                            <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Archiver le projet"
                                title="Archiver le projet"
                                onClick={() => setConfirmArchiveOpen(true)}
                                className="text-danger hover:bg-danger-soft"
                            >
                                <Archive className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        ))}
                    <Link href={routeUrl('projects.index')}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Projets
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`${project.reference} — ${project.name}`} />

            {/* Site & Norm Summary */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card className="p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted uppercase">
                        <MapPin className="h-4 w-4 text-primary" aria-hidden="true" /> Localisation &amp; Site
                    </div>
                    <div className="mt-2 text-sm font-semibold text-text">
                        {[project.city, project.country].filter(Boolean).join(', ')}
                    </div>
                    <div className="mt-1 font-mono text-xs text-muted tabular-nums">
                        GPS : {project.latitude ?? '—'}, {project.longitude ?? '—'} · Alt. {project.altitude_m ?? '—'} m
                    </div>
                </Card>

                {!lowVoltageOnly && (
<>
                <Card className="p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted uppercase">
                        <Sun className="h-4 w-4 text-accent" aria-hidden="true" /> Irradiance &amp; Températures
                    </div>
                    <div className="mt-2 font-mono text-sm font-semibold text-text tabular-nums">
                        HSP : {project.site_hsp_annual !== null ? `${formatNumber(project.site_hsp_annual, 2)} h/j` : 'Non renseignée'}
                    </div>
                    <div className="mt-1 text-xs text-muted">
                        Source : {project.solar_data_source ?? '—'} · T° : {project.site_temp_min_c ?? '—'} °C /{' '}
                        {project.site_temp_max_c ?? '—'} °C
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted uppercase">
                        <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" /> Référentiel normatif
                    </div>
                    <div className="mt-2 text-sm font-semibold text-text">
                        {project.norm_profile?.code ?? 'IEC-INTL'} — {project.norm_profile?.name ?? 'IEC International'}
                    </div>
                    <div className="mt-1 text-xs text-muted">
                        {project.norm_profile?.standard_reference ?? 'IEC 60364 / 62548'} (éd.{' '}
                        {project.norm_profile?.edition_version ?? '2024'})
                    </div>
                </Card>
</>
)}
            </div>

            {/* Buildings */}
            <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-heading text-base font-bold text-text">
                        Bâtiments &amp; Sous-installations ({project.buildings?.length ?? 0})
                    </h2>
                </div>
                {!project.buildings || project.buildings.length === 0 ? (
                    <EmptyState
                        icon={Building2}
                        title="Aucun bâtiment dans ce projet"
                        description="Ajoutez au moins un bâtiment ou une zone technique pour lancer les études."
                        action={
                            hasPermission(perms, 'buildings.create') && (
                                <Button size="sm" onClick={() => setBuildingModalOpen(true)}>
                                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter un bâtiment
                                </Button>
                            )
                        }
                    />
                ) : (
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {project.buildings.map((b) => (
                            <Card key={b.id} accentTop className="flex flex-col justify-between p-5">
                                <div>
                                    <div className="flex items-center justify-between">
                                        <span className="font-mono text-xs font-bold text-primary">{b.code}</span>
                                        {!lowVoltageOnly && <Badge tone="info">{SYSTEM_TYPE_LABELS[b.system_type] ?? b.system_type}</Badge>}
                                    </div>
                                    <h3 className="mt-2 font-heading text-base font-bold text-text">{b.name}</h3>
                                    <div className="mt-2 space-y-1 text-xs text-muted tabular-nums">
                                        <div>
                                            {PHASE_TYPE_LABELS[b.phase_type] ?? b.phase_type} · {b.nominal_voltage_v} V /{' '}
                                            {b.frequency_hz} Hz · Neutre <Term earthing={b.earthing_system}>{b.earthing_system}</Term>
                                        </div>
                                        {!lowVoltageOnly && <div>
                                            Toiture : {b.roof_area_m2 !== null ? `${formatNumber(b.roof_area_m2, 1)} m²` : '—'} ·
                                            Inclinaison {b.roof_tilt_deg ?? '—'}° · Ombrage {b.shading_loss_pct} %
                                        </div>}
                                    </div>
                                </div>
                                <div className="mt-4 border-t border-border pt-3">
                                    <Link href={routeUrl('projects.buildings.show', [project.id, b.id])}>
                                        <Button variant="primary" size="sm" className="w-full">
                                            Ouvrir le bâtiment →
                                        </Button>
                                    </Link>
                                </div>
                            </Card>
                        ))}
                    </div>
                )}
            </div>

            {/* Variants comparison table */}
            {!lowVoltageOnly && (
<Card className="mt-6 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-tech-grid px-5 py-3.5">
                    <div className="flex items-center gap-2">
                        <GitCompare className="h-4 w-4 text-primary" aria-hidden="true" />
                        <div>
                            <h2 className="font-heading text-sm font-bold text-text">
                                Comparaison des variantes de dimensionnement ({variants.length})
                            </h2>
                            <p className="text-xs text-muted">
                                Capturez un instantané des calculs courants pour comparer plusieurs scénarios côte à côte.
                            </p>
                        </div>
                    </div>
                    {hasPermission(perms, 'projects.update') && (
                        <Button variant="secondary" size="sm" onClick={() => setVariantModalOpen(true)}>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer variante
                        </Button>
                    )}
                </div>
                {variants.length === 0 ? (
                    <div className="p-5 text-xs text-muted">
                        Aucune variante enregistrée. Lancez vos calculs PV/Batterie/Simulation puis cliquez sur « Enregistrer variante » pour comparer différents scénarios.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-border text-xs">
                            <thead className="bg-surface-raised text-left font-semibold text-muted uppercase">
                                <tr>
                                    <th className="px-4 py-2.5">Code / Scénario</th>
                                    <th className="px-4 py-2.5 text-right">Conso. (kWh/j)</th>
                                    <th className="px-4 py-2.5 text-right">PV (kWc)</th>
                                    <th className="px-4 py-2.5 text-right">Batterie (kWh)</th>
                                    <th className="px-4 py-2.5 text-right">Autonomie</th>
                                    <th className="px-4 py-2.5">Compatibilité</th>
                                    <th className="px-4 py-2.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {variants.map((v) => {
                                    const m = v.snapshot_metrics_json ?? {};
                                    return (
                                        <tr key={v.id} className="hover:bg-bg/60">
                                            <td className="px-4 py-2.5">
                                                <div className="font-mono font-semibold text-primary">{v.code}</div>
                                                <div className="font-medium text-text">{v.name}</div>
                                                {v.description && <div className="text-muted">{v.description}</div>}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {formatNumber(m.daily_energy_kwh as number, 2)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-accent tabular-nums">
                                                {formatNumber(m.installed_pv_kwp as number, 2)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {formatNumber(m.battery_energy_kwh as number, 2)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {m.autonomy_rate_pct !== null && m.autonomy_rate_pct !== undefined
                                                    ? `${formatNumber(m.autonomy_rate_pct as number, 1)} %`
                                                    : m.battery_autonomy_days !== null && m.battery_autonomy_days !== undefined
                                                    ? `${formatNumber(m.battery_autonomy_days as number, 2)} j`
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                {m.is_compatible === true ? (
                                                    <Badge tone="success">Compatible</Badge>
                                                ) : m.is_compatible === false ? (
                                                    <Badge tone="danger">Non compatible</Badge>
                                                ) : (
                                                    <Badge tone="neutral">Non vérifié</Badge>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                {hasPermission(perms, 'projects.update') && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        aria-label={`Supprimer variante ${v.code}`}
                                                        onClick={() =>
                                                            router.delete(routeUrl('projects.variants.destroy', [project.id, v.id]))
                                                        }
                                                        className="text-danger hover:bg-danger-soft"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
)}

            {/* Recent Calculation Runs History */}
            <Card className="mt-6 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border bg-tech-grid px-5 py-3.5">
                    <History className="h-4 w-4 text-primary" aria-hidden="true" />
                    <h2 className="font-heading text-sm font-bold text-text">
                        Historique des calculs du projet ({recentRuns.length})
                    </h2>
                </div>
                {recentRuns.length === 0 ? (
                    <div className="p-5 text-xs text-muted">Aucun calcul encore exécuté sur ce projet.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-border text-xs">
                            <thead className="bg-surface-raised text-left font-semibold text-muted uppercase">
                                <tr>
                                    <th className="px-4 py-2.5">Date</th>
                                    <th className="px-4 py-2.5">Bâtiment</th>
                                    <th className="px-4 py-2.5">Module</th>
                                    <th className="px-4 py-2.5">Révision</th>
                                    <th className="px-4 py-2.5">Statut</th>
                                    <th className="px-4 py-2.5">Moteur</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {recentRuns.map((r) => {
                                    const rm = RUN_STATUS_META[r.status] ?? { label: r.status, tone: 'neutral' as const };
                                    return (
                                        <tr key={r.id} className="hover:bg-bg/60">
                                            <td className="px-4 py-2 font-mono text-muted tabular-nums">
                                                {formatDateTime(r.created_at)}
                                            </td>
                                            <td className="px-4 py-2 font-mono font-semibold text-text">
                                                {r.building?.code ?? '—'}
                                            </td>
                                            <td className="px-4 py-2 font-medium text-text">{MODULE_LABELS[r.module_type] ?? r.module_type}</td>
                                            <td className="px-4 py-2 font-mono">
                                                v{r.version_number} {r.is_current && <Badge tone="primary">Courante</Badge>}
                                            </td>
                                            <td className="px-4 py-2">
                                                <Badge tone={rm.tone}>{rm.label}</Badge>
                                            </td>
                                            <td className="px-4 py-2 font-mono text-muted">v{r.engine_version}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {/* Add Building Modal */}
            <Modal open={buildingModalOpen} onClose={() => setBuildingModalOpen(false)} title="Ajouter un bâtiment">
                <form onSubmit={submitBuilding} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <InputField label="Code (auto si vide)" value={bldForm.data.code} onChange={(e) => bldForm.setData('code', e.target.value)} error={bldForm.errors.code} placeholder="BAT-01" />
                        <InputField label="Nom du bâtiment" required value={bldForm.data.name} onChange={(e) => bldForm.setData('name', e.target.value)} error={bldForm.errors.name} />
                        <SelectField label="Usage" value={bldForm.data.usage_type} onChange={(e) => bldForm.setData('usage_type', e.target.value)}>
                            <option value="residential">Résidentiel</option>
                            <option value="commercial">Commercial / Tertiaire</option>
                            <option value="industrial">Industriel</option>
                            <option value="healthcare">Santé / Clinique</option>
                            <option value="agricultural">Agricole</option>
                            <option value="other">Autre</option>
                        </SelectField>
                        {!lowVoltageOnly && (
<>
<SelectField label="Type de système" hint={describeOption('system_type', bldForm.data.system_type)} value={bldForm.data.system_type} onChange={(e) => bldForm.setData('system_type', e.target.value)}>
                            <option value="hybrid">Hybride (PV + Batteries + Réseau/GE)</option>
                            <option value="off_grid">Autonome (Off-grid)</option>
                            <option value="on_grid">Raccordé réseau (On-grid)</option>
                            <option value="backup">Secours (Backup)</option>
                        </SelectField>
</>
)}
                        <SelectField
                            label="Phase" hint={describeOption('phase_type', bldForm.data.phase_type)}
                            value={bldForm.data.phase_type}
                            onChange={(e) =>
                                bldForm.setData({
                                    ...bldForm.data,
                                    phase_type: e.target.value,
                                    nominal_voltage_v: e.target.value === 'three_phase' ? '400' : '230',
                                })
                            }
                        >
                            <option value="three_phase">Triphasé (3~ 400 V)</option>
                            <option value="single_phase">Monophasé (1~ 230 V)</option>
                        </SelectField>
                        <InputField label="Tension nominale" unit="V" type="number" required value={bldForm.data.nominal_voltage_v} onChange={(e) => bldForm.setData('nominal_voltage_v', e.target.value)} />
                        <SelectField label="Fréquence" hint={describeOption('frequency_hz', bldForm.data.frequency_hz)} value={bldForm.data.frequency_hz} onChange={(e) => bldForm.setData('frequency_hz', e.target.value)}>
                            <option value="50">50 Hz</option>
                            <option value="60">60 Hz</option>
                        </SelectField>
                        <SelectField label="Régime de neutre" hint={earthingDescription(bldForm.data.earthing_system)} value={bldForm.data.earthing_system} onChange={(e) => bldForm.setData('earthing_system', e.target.value)}>
                            <EarthingOptions />
                        </SelectField>
                        {!lowVoltageOnly && (
<>
<InputField label="Surface toiture dispo." unit="m²" type="number" step="0.1" value={bldForm.data.roof_area_m2} onChange={(e) => bldForm.setData('roof_area_m2', e.target.value)} />
                        <InputField label="Inclinaison toiture" hint={TERMS.roof_tilt_deg} unit="°" type="number" value={bldForm.data.roof_tilt_deg} onChange={(e) => bldForm.setData('roof_tilt_deg', e.target.value)} />
                        <InputField label="Azimut" hint={TERMS.roof_azimuth_deg} unit="°" type="number" value={bldForm.data.roof_azimuth_deg} onChange={(e) => bldForm.setData('roof_azimuth_deg', e.target.value)} />
                        <InputField label="Pertes ombrage estimées" hint={TERMS.shading_loss_pct} unit="%" type="number" step="0.5" value={bldForm.data.shading_loss_pct} onChange={(e) => bldForm.setData('shading_loss_pct', e.target.value)} />
</>
)}
                    </div>
                    <TextareaField label="Notes" rows={2} value={bldForm.data.notes} onChange={(e) => bldForm.setData('notes', e.target.value)} />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setBuildingModalOpen(false)}>Annuler</Button>
                        <Button type="submit" loading={bldForm.processing}>Ajouter le bâtiment</Button>
                    </div>
                </form>
            </Modal>

            {/* Edit Project Modal */}
            <Modal open={editModalOpen} onClose={() => setEditModalOpen(false)} title="Modifier le projet" maxWidth="max-w-3xl">
                <form onSubmit={submitEdit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField label="Activité" required value={editForm.data.activity} onChange={(e) => editForm.setData('activity', e.target.value as ProjectActivity)} error={editForm.errors.activity} className="sm:col-span-2">
                            {Object.entries(PROJECT_ACTIVITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </SelectField>
                        <SelectField label="Client" required value={editForm.data.client_id} onChange={(e) => editForm.setData('client_id', e.target.value)} error={editForm.errors.client_id}>
                            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </SelectField>
                        <SelectField label="Statut" required value={editForm.data.status} onChange={(e) => editForm.setData('status', e.target.value as Project['status'])} error={editForm.errors.status}>
                            <option value="draft">Brouillon</option>
                            <option value="in_study">En étude</option>
                            <option value="quoted">Devisé</option>
                            <option value="approved">Approuvé</option>
                            <option value="archived">Archivé</option>
                        </SelectField>
                        <InputField label="Nom du projet" required value={editForm.data.name} onChange={(e) => editForm.setData('name', e.target.value)} error={editForm.errors.name} className="sm:col-span-2" />
                        {editForm.data.activity !== 'low_voltage' && (
<>
<SelectField label="Profil normatif" hint={normProfileDescription(normProfiles.find((n) => String(n.id) === String(editForm.data.norm_profile_id)))} value={editForm.data.norm_profile_id} onChange={(e) => editForm.setData('norm_profile_id', e.target.value)}>
                            {normProfiles.map((n) => <option key={n.id} value={n.id}>{n.code} — {n.name}</option>)}
                        </SelectField>
</>
)}
                        <SelectField label="Visibilité" value={editForm.data.visibility} onChange={(e) => editForm.setData('visibility', e.target.value as 'organization' | 'private' | 'shared')}>
                            <option value="organization">Partagé organisation</option>
                            <option value="private">Privé (usage personnel)</option>
                        </SelectField>
                        <InputField label="Pays" required value={editForm.data.country} onChange={(e) => editForm.setData('country', e.target.value)} error={editForm.errors.country} />
                        <CityField value={editForm.data.city} onChange={(e) => { const city = e.target.value; editForm.setData((x) => ({ ...x, city, country: countryOfCity(city) ?? x.country })); }} error={editForm.errors.city} />
                        {editForm.data.activity !== 'low_voltage' && (
<>
<InputField label="Latitude" type="number" step="0.0001" value={editForm.data.latitude} onChange={(e) => editForm.setData('latitude', e.target.value)} error={editForm.errors.latitude} />
                        <InputField label="Longitude" type="number" step="0.0001" value={editForm.data.longitude} onChange={(e) => editForm.setData('longitude', e.target.value)} error={editForm.errors.longitude} />
                        <InputField label="HSP annuelle" hint={TERMS.hsp} unit="h/j" type="number" step="0.01" value={editForm.data.site_hsp_annual} onChange={(e) => { const hsp = e.target.value; editForm.setData((x) => changeHsp(x, hsp, SOLAR_FIELDS, 'annual')); }} error={editForm.errors.site_hsp_annual} />
                        <InputField label="Source données solaires" value={editForm.data.solar_data_source} onChange={(e) => editForm.setData('solar_data_source', e.target.value)} error={editForm.errors.solar_data_source} />
                        <InputField label="T° min" hint={TERMS.site_temp_min} unit="°C" type="number" step="0.5" value={editForm.data.site_temp_min_c} onChange={(e) => editForm.setData('site_temp_min_c', e.target.value)} error={editForm.errors.site_temp_min_c} />
                        <InputField label="T° max" hint={TERMS.site_temp_max} unit="°C" type="number" step="0.5" value={editForm.data.site_temp_max_c} onChange={(e) => editForm.setData('site_temp_max_c', e.target.value)} error={editForm.errors.site_temp_max_c} />
</>
)}
                    </div>
                    {editForm.data.activity !== 'low_voltage' && <CitySolarNote form={editForm.data} fields={SOLAR_FIELDS} basis="annual" onApply={(next) => editForm.setData(next)} />}
                    <TextareaField label="Description" rows={2} value={editForm.data.description} onChange={(e) => editForm.setData('description', e.target.value)} error={editForm.errors.description} />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setEditModalOpen(false)}>Annuler</Button>
                        <Button type="submit" loading={editForm.processing}>Enregistrer</Button>
                    </div>
                </form>
            </Modal>

            {/* Save Variant Snapshot Modal */}
            <Modal open={variantModalOpen} onClose={() => setVariantModalOpen(false)} title="Enregistrer une variante de dimensionnement">
                <form onSubmit={submitVariant} className="space-y-4">
                    <InputField label="Nom de la variante" required value={variantForm.data.name} onChange={(e) => variantForm.setData('name', e.target.value)} error={variantForm.errors.name} placeholder="Ex. Scénario Autonomie 2 jours LFP" />
                    {project.buildings && project.buildings.length > 0 && (
                        <SelectField label="Bâtiment de référence" value={variantForm.data.building_id} onChange={(e) => variantForm.setData('building_id', e.target.value)}>
                            {project.buildings.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                        </SelectField>
                    )}
                    <TextareaField label="Hypothèses / commentaire" rows={2} value={variantForm.data.description} onChange={(e) => variantForm.setData('description', e.target.value)} />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setVariantModalOpen(false)}>Annuler</Button>
                        <Button type="submit" loading={variantForm.processing}>Capturer la variante</Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={confirmArchiveOpen}
                onClose={() => setConfirmArchiveOpen(false)}
                onConfirm={() => {
                    setConfirmArchiveOpen(false);
                    router.post(routeUrl('projects.archive', project.id));
                }}
                tone="warning"
                title="Archiver le projet"
                message={`Le projet « ${project.reference} » sera placé dans les archives (sans perte de données) et restera restaurable à tout moment.`}
                confirmLabel="Archiver le projet"
            />
        </AppLayout>
    );
}
