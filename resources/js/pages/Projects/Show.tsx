import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    Building2,
    MapPin,
    Pencil,
    Plus,
    ShieldCheck,
    Sun,
    Thermometer,
    Trash2,
    Zap,
} from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import {
    Badge,
    Button,
    Card,
    DemoBadge,
    InputField,
    Modal,
    SelectField,
} from '@/components/ui/Primitives';
import type { Building, NormProfile, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface ProjectShowProps {
    project: Project;
    clients: Array<{ id: number; name: string }>;
    normProfiles: NormProfile[];
}

const systemLabels: Record<Building['system_type'], string> = {
    off_grid: 'Hors-réseau (Off-Grid)',
    hybrid: 'Hybride',
    on_grid: 'Raccordé réseau (On-Grid)',
    backup: 'Secours / Backup',
};

const usageLabels: Record<Building['usage_type'], string> = {
    residential: 'Résidentiel',
    commercial: 'Commercial / Tertiaire',
    industrial: 'Industriel',
    healthcare: 'Santé / Médical',
    agricultural: 'Agricole',
    other: 'Autre',
};

export default function ProjectShow({ project, clients, normProfiles }: ProjectShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [buildingModalOpen, setBuildingModalOpen] = useState(false);
    const [editProjectOpen, setEditProjectOpen] = useState(false);

    const pForm = useForm({
        client_id: String(project.client_id),
        norm_profile_id: project.norm_profile_id ? String(project.norm_profile_id) : '',
        name: project.name,
        description: project.description ?? '',
        status: project.status,
        country: project.country,
        city: project.city ?? '',
        address: project.address ?? '',
        latitude: project.latitude !== null ? String(project.latitude) : '',
        longitude: project.longitude !== null ? String(project.longitude) : '',
        altitude_m: project.altitude_m !== null ? String(project.altitude_m) : '',
        site_hsp_annual: project.site_hsp_annual !== null ? String(project.site_hsp_annual) : '',
        site_temp_min_c: project.site_temp_min_c !== null ? String(project.site_temp_min_c) : '',
        site_temp_max_c: project.site_temp_max_c !== null ? String(project.site_temp_max_c) : '',
        solar_data_source: project.solar_data_source ?? '',
    });

    const submitProjectEdit = (e: React.FormEvent) => {
        e.preventDefault();
        pForm.put(routeUrl('projects.update', project.id), {
            onSuccess: () => setEditProjectOpen(false),
        });
    };

    const bForm = useForm({
        code: '',
        name: '',
        usage_type: 'commercial' as Building['usage_type'],
        system_type: 'hybrid' as Building['system_type'],
        phase_type: 'three_phase' as Building['phase_type'],
        nominal_voltage_v: '400',
        frequency_hz: '50',
        earthing_system: 'TT' as Building['earthing_system'],
        roof_area_m2: '',
        roof_azimuth_deg: '0',
        roof_tilt_deg: '12',
        shading_loss_pct: '0',
        notes: '',
    });

    const submitBuilding = (e: React.FormEvent) => {
        e.preventDefault();
        bForm.post(routeUrl('projects.buildings.store', project.id), {
            onSuccess: () => {
                setBuildingModalOpen(false);
                bForm.reset();
            },
        });
    };

    const deleteProject = () => {
        if (!window.confirm(`Archiver le projet ${project.reference} ?`)) return;
        router.delete(routeUrl('projects.destroy', project.id));
    };

    return (
        <AppLayout
            title={`${project.reference} — ${project.name}`}
            subtitle={`Client : ${project.client?.name ?? '—'}`}
            actions={
                <div className="flex items-center gap-2">
                    <Link href={routeUrl('projects.index')}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Projets
                        </Button>
                    </Link>
                    {hasPermission(perms, 'projects.update') && (
                        <Button variant="secondary" size="sm" onClick={() => setEditProjectOpen(true)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Modifier projet
                        </Button>
                    )}
                    {hasPermission(perms, 'buildings.create') && (
                        <Button variant="accent" size="sm" onClick={() => setBuildingModalOpen(true)}>
                            <Plus className="h-4 w-4" />
                            Ajouter un bâtiment
                        </Button>
                    )}
                    {hasPermission(perms, 'projects.delete') && (
                        <Button variant="ghost" size="sm" onClick={deleteProject} className="text-rose-600">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={project.reference} />

            {/* Project Site & Norm Summary */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card className="p-4">
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                            <MapPin className="h-3.5 w-3.5" /> Site & Localisation
                        </span>
                        {project.is_demo && <DemoBadge />}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-slate-900">
                        {[project.city, project.country].filter(Boolean).join(', ')}
                    </div>
                    <div className="mt-1 font-mono text-xs text-slate-500">
                        {project.latitude !== null && project.longitude !== null
                            ? `${project.latitude}, ${project.longitude}`
                            : 'Coordonnées GPS non renseignées'}
                    </div>
                </Card>

                <Card className="p-4">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                        <Sun className="h-3.5 w-3.5 text-amber-500" /> Données solaires & thermiques
                    </span>
                    <div className="mt-2 flex items-baseline gap-4 tabular-nums">
                        <span className="text-sm font-semibold text-slate-900">
                            HSP : {project.site_hsp_annual ? `${project.site_hsp_annual} h/j` : 'Manquante'}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-slate-600">
                            <Thermometer className="h-3.5 w-3.5" />
                            {project.site_temp_min_c ?? '?'}°C / {project.site_temp_max_c ?? '?'}°C
                        </span>
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-500" title={project.solar_data_source ?? ''}>
                        Source : {project.solar_data_source ?? 'Non documentée'}
                    </div>
                </Card>

                <Card className="p-4">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Référentiel normatif
                    </span>
                    <div className="mt-2 text-sm font-semibold text-slate-900">
                        {project.norm_profile ? `${project.norm_profile.code} — ${project.norm_profile.name}` : 'Non défini'}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                        {project.norm_profile?.standard_reference ?? 'Sélectionnez un profil IEC dans les paramètres projet.'}
                    </div>
                </Card>
            </div>

            {/* Buildings List */}
            <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-slate-900">
                            Bâtiments du projet ({project.buildings?.length ?? 0})
                        </h2>
                        <p className="text-xs text-slate-500">
                            Chaque bâtiment dispose de son propre système électrique, bilan énergétique, dimensionnement et schéma.
                        </p>
                    </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                    {!project.buildings || project.buildings.length === 0 ? (
                        <Card className="col-span-full p-10 text-center text-sm text-slate-500">
                            <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                            Aucun bâtiment défini dans ce projet. Ajoutez un premier bâtiment pour démarrer les études.
                        </Card>
                    ) : (
                        project.buildings.map((building) => (
                            <Card key={building.id} className="p-5 transition hover:border-amber-300">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <span className="font-mono text-xs font-semibold text-amber-700">
                                            {building.code}
                                        </span>
                                        <h3 className="text-base font-semibold text-slate-900">{building.name}</h3>
                                    </div>
                                    <Badge tone="blue">{systemLabels[building.system_type]}</Badge>
                                </div>

                                <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                                    <div>
                                        <span className="text-slate-400">Usage :</span> {usageLabels[building.usage_type]}
                                    </div>
                                    <div className="tabular-nums">
                                        <span className="text-slate-400">Réseau :</span>{' '}
                                        {building.phase_type === 'three_phase' ? 'Triphasé' : 'Monophasé'}{' '}
                                        {building.nominal_voltage_v}V / {building.frequency_hz}Hz
                                    </div>
                                    <div>
                                        <span className="text-slate-400">Régime neutre :</span> {building.earthing_system}
                                    </div>
                                    <div className="tabular-nums">
                                        <span className="text-slate-400">Toiture :</span>{' '}
                                        {building.roof_area_m2 ? `${building.roof_area_m2} m²` : 'Non renseignée'}
                                    </div>
                                </div>

                                <div className="mt-4 flex items-center justify-between">
                                    <span className="flex items-center gap-1 text-xs text-slate-500">
                                        <Zap className="h-3.5 w-3.5 text-amber-500" />
                                        Espace d&apos;étude indépendant
                                    </span>
                                    <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                                        <Button variant="primary" size="sm">
                                            Ouvrir le bâtiment
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Button>
                                    </Link>
                                </div>
                            </Card>
                        ))
                    )}
                </div>
            </div>

            <Modal
                open={buildingModalOpen}
                onClose={() => setBuildingModalOpen(false)}
                title="Ajouter un bâtiment au projet"
                subtitle="Définissez l'architecture électrique de base de ce bâtiment."
            >
                <form onSubmit={submitBuilding} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <InputField
                            label="Code (auto si vide)"
                            value={bForm.data.code}
                            onChange={(e) => bForm.setData('code', e.target.value)}
                            error={bForm.errors.code}
                            placeholder="Ex. BAT-03"
                        />
                        <InputField
                            label="Nom du bâtiment"
                            required
                            value={bForm.data.name}
                            onChange={(e) => bForm.setData('name', e.target.value)}
                            error={bForm.errors.name}
                            placeholder="Ex. Atelier de production"
                        />
                        <SelectField
                            label="Usage"
                            required
                            value={bForm.data.usage_type}
                            onChange={(e) => bForm.setData('usage_type', e.target.value as Building['usage_type'])}
                        >
                            <option value="residential">Résidentiel</option>
                            <option value="commercial">Commercial / Tertiaire</option>
                            <option value="industrial">Industriel</option>
                            <option value="healthcare">Santé / Médical</option>
                            <option value="agricultural">Agricole</option>
                            <option value="other">Autre</option>
                        </SelectField>
                        <SelectField
                            label="Architecture solaire"
                            required
                            value={bForm.data.system_type}
                            onChange={(e) => bForm.setData('system_type', e.target.value as Building['system_type'])}
                        >
                            <option value="hybrid">Hybride</option>
                            <option value="off_grid">Hors-réseau (Off-Grid)</option>
                            <option value="on_grid">Raccordé réseau (On-Grid)</option>
                            <option value="backup">Secours / Backup</option>
                        </SelectField>
                        <SelectField
                            label="Phases"
                            required
                            value={bForm.data.phase_type}
                            onChange={(e) => {
                                const phase = e.target.value as Building['phase_type'];
                                bForm.setData({
                                    ...bForm.data,
                                    phase_type: phase,
                                    nominal_voltage_v: phase === 'three_phase' ? '400' : '230',
                                });
                            }}
                        >
                            <option value="single_phase">Monophasé (230V)</option>
                            <option value="three_phase">Triphasé (400V)</option>
                        </SelectField>
                        <InputField
                            label="Tension nominale (V)"
                            type="number"
                            required
                            value={bForm.data.nominal_voltage_v}
                            onChange={(e) => bForm.setData('nominal_voltage_v', e.target.value)}
                            error={bForm.errors.nominal_voltage_v}
                        />
                        <SelectField
                            label="Fréquence (Hz)"
                            required
                            value={bForm.data.frequency_hz}
                            onChange={(e) => bForm.setData('frequency_hz', e.target.value)}
                        >
                            <option value="50">50 Hz</option>
                            <option value="60">60 Hz</option>
                        </SelectField>
                        <SelectField
                            label="Régime de neutre"
                            required
                            value={bForm.data.earthing_system}
                            onChange={(e) => bForm.setData('earthing_system', e.target.value as Building['earthing_system'])}
                        >
                            <option value="TT">TT</option>
                            <option value="TN-S">TN-S</option>
                            <option value="TN-C-S">TN-C-S</option>
                            <option value="IT">IT</option>
                        </SelectField>
                        <InputField
                            label="Surface toiture disponible (m²)"
                            type="number"
                            step="0.5"
                            value={bForm.data.roof_area_m2}
                            onChange={(e) => bForm.setData('roof_area_m2', e.target.value)}
                            error={bForm.errors.roof_area_m2}
                        />
                        <InputField
                            label="Inclinaison / Tilt (°)"
                            type="number"
                            step="1"
                            value={bForm.data.roof_tilt_deg}
                            onChange={(e) => bForm.setData('roof_tilt_deg', e.target.value)}
                            error={bForm.errors.roof_tilt_deg}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setBuildingModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={bForm.processing}>
                            Enregistrer le bâtiment
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                open={editProjectOpen}
                onClose={() => setEditProjectOpen(false)}
                title={`Modifier le projet ${project.reference}`}
                maxWidth="max-w-3xl"
            >
                <form onSubmit={submitProjectEdit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField
                            label="Client"
                            required
                            value={pForm.data.client_id}
                            onChange={(e) => pForm.setData('client_id', e.target.value)}
                            error={pForm.errors.client_id}
                        >
                            {clients.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </SelectField>
                        <SelectField
                            label="Statut"
                            required
                            value={pForm.data.status}
                            onChange={(e) => pForm.setData('status', e.target.value as Project['status'])}
                        >
                            <option value="draft">Brouillon</option>
                            <option value="in_study">En étude</option>
                            <option value="quoted">Devis émis</option>
                            <option value="approved">Validé</option>
                            <option value="archived">Archivé</option>
                        </SelectField>
                        <InputField
                            label="Intitulé du projet"
                            required
                            className="sm:col-span-2"
                            value={pForm.data.name}
                            onChange={(e) => pForm.setData('name', e.target.value)}
                            error={pForm.errors.name}
                        />
                        <SelectField
                            label="Profil normatif IEC"
                            className="sm:col-span-2"
                            value={pForm.data.norm_profile_id}
                            onChange={(e) => pForm.setData('norm_profile_id', e.target.value)}
                        >
                            <option value="">Aucun</option>
                            {normProfiles.map((n) => (
                                <option key={n.id} value={n.id}>{n.code} — {n.name}</option>
                            ))}
                        </SelectField>
                        <InputField label="Pays" required value={pForm.data.country} onChange={(e) => pForm.setData('country', e.target.value)} />
                        <InputField label="Ville" value={pForm.data.city} onChange={(e) => pForm.setData('city', e.target.value)} />
                        <InputField label="Latitude" type="number" step="0.0001" value={pForm.data.latitude} onChange={(e) => pForm.setData('latitude', e.target.value)} />
                        <InputField label="Longitude" type="number" step="0.0001" value={pForm.data.longitude} onChange={(e) => pForm.setData('longitude', e.target.value)} />
                        <InputField label="HSP moyenne (h/j)" type="number" step="0.05" value={pForm.data.site_hsp_annual} onChange={(e) => pForm.setData('site_hsp_annual', e.target.value)} error={pForm.errors.site_hsp_annual} />
                        <div className="grid grid-cols-2 gap-2">
                            <InputField label="T min (°C)" type="number" step="0.5" value={pForm.data.site_temp_min_c} onChange={(e) => pForm.setData('site_temp_min_c', e.target.value)} />
                            <InputField label="T max (°C)" type="number" step="0.5" value={pForm.data.site_temp_max_c} onChange={(e) => pForm.setData('site_temp_max_c', e.target.value)} error={pForm.errors.site_temp_max_c} />
                        </div>
                        <InputField
                            label="Source des données solaires"
                            className="sm:col-span-2"
                            value={pForm.data.solar_data_source}
                            onChange={(e) => pForm.setData('solar_data_source', e.target.value)}
                            error={pForm.errors.solar_data_source}
                        />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setEditProjectOpen(false)}>Annuler</Button>
                        <Button type="submit" disabled={pForm.processing}>Enregistrer</Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
