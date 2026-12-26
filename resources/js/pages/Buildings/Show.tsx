import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    BatteryCharging,
    Cable,
    Camera,
    Plug,
    Cpu,
    DraftingCompass,
    Pencil,
    ShieldCheck,
    Sliders,
    Sun,
    Trash2,
    Zap,
} from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { EarthingOptions, Term } from '@/components/ui/Term';
import { TERMS, earthingDescription, describeOption } from '@/lib/glossary';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    InputField,
    Modal,
    SelectField,
    TextareaField,
} from '@/components/ui/Primitives';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import type { Building, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { formatNumber, PHASE_TYPE_LABELS, SYSTEM_TYPE_LABELS } from '@/lib/format';

export default function BuildingShow({ project, building }: { project: Project; building: Building }) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const [editOpen, setEditOpen] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

    const form = useForm({
        code: building.code,
        name: building.name,
        usage_type: building.usage_type,
        system_type: building.system_type,
        phase_type: building.phase_type,
        nominal_voltage_v: String(building.nominal_voltage_v),
        frequency_hz: String(building.frequency_hz),
        earthing_system: building.earthing_system,
        roof_area_m2: building.roof_area_m2 !== null ? String(building.roof_area_m2) : '',
        roof_azimuth_deg: building.roof_azimuth_deg !== null ? String(building.roof_azimuth_deg) : '',
        roof_tilt_deg: building.roof_tilt_deg !== null ? String(building.roof_tilt_deg) : '',
        shading_loss_pct: String(building.shading_loss_pct),
        notes: building.notes ?? '',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.put(routeUrl('projects.buildings.update', [project.id, building.id]), {
            onSuccess: () => setEditOpen(false),
        });
    };

    const lowVoltageOnly = project.activity === 'low_voltage';
    const allModules = [
        {
            key: 'rooms',
            step: 'Électricité',
            title: 'Étude pièce par pièce',
            desc: 'Prises, éclairage et appareils par pièce : circuits, câbles, différentiels, tableau et matériel.',
            icon: Plug,
            href: routeUrl('projects.buildings.rooms.show', [project.id, building.id]),
            tone: 'primary' as const,
        },
        {
            key: 'low_voltage',
            step: 'Courants faibles',
            title: 'Caméras, accès, alarme, interphone, incendie',
            desc: 'Stockage vidéo, enregistreur, PoE, centrales, batteries de secours, câbles et liste du matériel.',
            icon: Camera,
            href: routeUrl('projects.buildings.low-voltage.show', [project.id, building.id]),
            tone: 'accent' as const,
        },
        {
            key: 'energy',
            step: 'Étape 1',
            title: 'Bilan énergétique 24 h',
            desc: 'Appareils, puissances, tension/courant, jours/semaine, profil horaire et répartition par catégorie.',
            icon: Zap,
            href: routeUrl('projects.buildings.energy.show', [project.id, building.id]),
            tone: 'primary' as const,
        },
        {
            step: 'Étape 2a',
            title: 'Dimensionnement champ PV',
            desc: 'Performance Ratio décomposé, nombre de panneaux, contrôle surface toiture et productible.',
            icon: Sun,
            href: `${routeUrl('projects.buildings.solar.show', [project.id, building.id])}?tab=pv`,
            tone: 'accent' as const,
        },
        {
            step: 'Étape 2b',
            title: 'Parc batteries & BMS',
            desc: 'Autonomie, DoD, architecture série/parallèle et vérification des courants BMS.',
            icon: BatteryCharging,
            href: `${routeUrl('projects.buildings.solar.show', [project.id, building.id])}?tab=battery`,
            tone: 'success' as const,
        },
        {
            step: 'Étape 2c',
            title: 'Régulateur de charge MPPT / PWM',
            desc: 'Vérification Voc à froid, courant admissible, compatibilité bus batterie et pertes PWM.',
            icon: Sliders,
            href: `${routeUrl('projects.buildings.solar.show', [project.id, building.id])}?tab=controller`,
            tone: 'accent' as const,
        },
        {
            step: 'Étape 2d',
            title: 'Onduleurs & Compatibilité IEC 62548',
            desc: 'Strings Voc froid / Vmpp chaud, fenêtre MPPT, fusibles gPV et ratio DC/AC.',
            icon: Cpu,
            href: `${routeUrl('projects.buildings.solar.show', [project.id, building.id])}?tab=compatibility`,
            tone: 'info' as const,
        },
        {
            step: 'Étape 3',
            title: 'Calculs électriques IEC 60364 / 60909',
            desc: 'Sections de câbles, chutes de tension, protections, Icc, prise de terre et équilibrage L1/L2/L3.',
            icon: Cable,
            href: routeUrl('projects.buildings.electrical.show', [project.id, building.id]),
            tone: 'primary' as const,
        },
        {
            key: 'diagrams',
            step: 'Étape 4',
            title: 'Éditeur de schémas & Plans CAO',
            desc: '10 familles de schémas IEC, vérifications électriques, import PDF/DXF et exports SVG/PNG/DXF/PDF.',
            icon: DraftingCompass,
            href: routeUrl('projects.buildings.diagrams.index', [project.id, building.id]),
            tone: 'info' as const,
        },
        {
            step: 'Étape 5',
            title: 'Simulation horaire 24 h / 8 760 h',
            desc: 'Bilan conservatif heure par heure, SOC batterie, autoconsommation, surplus et déficit (ENS).',
            icon: Activity,
            href: routeUrl('projects.buildings.simulation.show', [project.id, building.id]),
            tone: 'success' as const,
        },
    ];
    const modules = allModules.filter(({ key }) =>
        lowVoltageOnly ? key !== undefined : project.activity === 'mixed' || key !== 'low_voltage',
    );

    return (
        <AppLayout
            title={`${building.code} — ${building.name}`}
            subtitle={lowVoltageOnly ? project.reference : `${project.reference} · ${SYSTEM_TYPE_LABELS[building.system_type] ?? building.system_type}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    {hasPermission(perms, 'buildings.update') && (
                        <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Modifier
                        </Button>
                    )}
                    {hasPermission(perms, 'buildings.delete') && (
                        <Button
                            variant="ghost"
                            size="sm"
                            aria-label="Archiver le bâtiment"
                            onClick={() => setConfirmDeleteOpen(true)}
                            className="text-danger hover:bg-danger-soft"
                        >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={`${building.code} — ${building.name}`} />

            <ProjectContextBar project={project} building={building} activeStep="overview" />

            <Card className="mb-6 p-5">
                <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <div className="text-muted">Architecture réseau</div>
                        <div className="mt-1 font-mono font-semibold text-text">
                            {PHASE_TYPE_LABELS[building.phase_type] ?? building.phase_type} · {building.nominal_voltage_v} V / {building.frequency_hz} Hz
                        </div>
                    </div>
                    <div>
                        <div className="text-muted">Schéma de liaison à la terre</div>
                        <div className="mt-1 flex items-center gap-1.5 font-mono font-semibold text-text">
                            <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                            Régime de neutre <Term earthing={building.earthing_system}>{building.earthing_system}</Term>
                        </div>
                    </div>
                    {!lowVoltageOnly && (
                    <>
                    <div>
                        <div className="text-muted">Toiture / Implantation PV</div>
                        <div className="mt-1 font-mono font-semibold text-text tabular-nums">
                            {building.roof_area_m2 !== null ? `${formatNumber(building.roof_area_m2, 1)} m²` : 'Surface non saisie'} ·{' '}
                            {building.roof_tilt_deg ?? '—'}° / Az. {building.roof_azimuth_deg ?? '—'}°
                        </div>
                    </div>
                    <div>
                        <div className="text-muted">Pertes par ombrage déclarées</div>
                        <div className="mt-1 font-mono font-semibold text-accent tabular-nums">
                            {formatNumber(building.shading_loss_pct, 1)} %
                        </div>
                    </div>
                    </>
                    )}
                </div>
            </Card>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {modules.map((m) => {
                    const Icon = m.icon;
                    return (
                        <Link key={m.title} href={m.href} className="group block">
                            <Card accentTop className="flex h-full flex-col justify-between p-5 transition hover:border-primary">
                                <div>
                                    <div className="flex items-center justify-between">
                                        <span className="font-mono text-xs font-semibold text-muted">{lowVoltageOnly && m.key !== 'low_voltage' && m.key !== 'rooms' ? 'Complément' : m.step}</span>
                                        <Badge tone={m.tone}>
                                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                        </Badge>
                                    </div>
                                    <h3 className="mt-3 font-heading text-sm font-bold text-text group-hover:text-primary">
                                        {m.title}
                                    </h3>
                                    <p className="mt-1 text-xs leading-relaxed text-muted">{m.desc}</p>
                                </div>
                                <div className="mt-4 font-mono text-xs font-semibold text-primary">
                                    Ouvrir le module →
                                </div>
                            </Card>
                        </Link>
                    );
                })}
            </div>

            <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Modifier ${building.code}`}>
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <InputField label="Code" required value={form.data.code} onChange={(e) => form.setData('code', e.target.value)} error={form.errors.code} />
                        <InputField label="Nom" required value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} />
                        <SelectField label="Usage" value={form.data.usage_type} onChange={(e) => form.setData('usage_type', e.target.value as Building['usage_type'])}>
                            <option value="residential">Résidentiel</option>
                            <option value="commercial">Commercial</option>
                            <option value="industrial">Industriel</option>
                            <option value="healthcare">Santé</option>
                            <option value="agricultural">Agricole</option>
                            <option value="other">Autre</option>
                        </SelectField>
                        <SelectField label="Système" hint={describeOption('system_type', form.data.system_type)} value={form.data.system_type} onChange={(e) => form.setData('system_type', e.target.value as Building['system_type'])}>
                            <option value="hybrid">Hybride</option>
                            <option value="off_grid">Autonome</option>
                            <option value="on_grid">On-grid</option>
                            <option value="backup">Backup</option>
                        </SelectField>
                        <SelectField label="Phase" hint={describeOption('phase_type', form.data.phase_type)} value={form.data.phase_type} onChange={(e) => form.setData('phase_type', e.target.value as Building['phase_type'])}>
                            <option value="single_phase">Monophasé</option>
                            <option value="three_phase">Triphasé</option>
                        </SelectField>
                        <InputField label="Tension nominale" unit="V" type="number" value={form.data.nominal_voltage_v} onChange={(e) => form.setData('nominal_voltage_v', e.target.value)} error={form.errors.nominal_voltage_v} />
                        <SelectField label="Fréquence" hint={describeOption('frequency_hz', form.data.frequency_hz)} value={form.data.frequency_hz} onChange={(e) => form.setData('frequency_hz', e.target.value)}>
                            <option value="50">50 Hz</option>
                            <option value="60">60 Hz</option>
                        </SelectField>
                        <SelectField label="Régime de neutre" hint={earthingDescription(form.data.earthing_system)} value={form.data.earthing_system} onChange={(e) => form.setData('earthing_system', e.target.value as Building['earthing_system'])}>
                            <EarthingOptions />
                        </SelectField>
                        {!lowVoltageOnly && (
                            <>
                        <InputField label="Surface toiture" unit="m²" type="number" step="0.1" value={form.data.roof_area_m2} onChange={(e) => form.setData('roof_area_m2', e.target.value)} error={form.errors.roof_area_m2} />
                        <InputField label="Inclinaison" hint={TERMS.roof_tilt_deg} unit="°" type="number" value={form.data.roof_tilt_deg} onChange={(e) => form.setData('roof_tilt_deg', e.target.value)} error={form.errors.roof_tilt_deg} />
                        <InputField label="Azimut" hint={TERMS.roof_azimuth_deg} unit="°" type="number" value={form.data.roof_azimuth_deg} onChange={(e) => form.setData('roof_azimuth_deg', e.target.value)} error={form.errors.roof_azimuth_deg} />
                        <InputField label="Pertes ombrage" hint={TERMS.shading_loss_pct} unit="%" type="number" step="0.5" value={form.data.shading_loss_pct} onChange={(e) => form.setData('shading_loss_pct', e.target.value)} error={form.errors.shading_loss_pct} />
                            </>
                        )}
                    </div>
                    <TextareaField label="Notes" rows={2} value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} error={form.errors.notes} />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>Annuler</Button>
                        <Button type="submit" loading={form.processing}>Enregistrer</Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={confirmDeleteOpen}
                onClose={() => setConfirmDeleteOpen(false)}
                onConfirm={() => router.delete(routeUrl('projects.buildings.destroy', [project.id, building.id]))}
                title="Archiver le bâtiment"
                message={`Confirmez-vous l'archivage du bâtiment « ${building.code} — ${building.name} » ?`}
                confirmLabel="Archiver"
            />
        </AppLayout>
    );
}
