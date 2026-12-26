import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Building2, FolderKanban, MapPin, Plus, Search, Sun } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { CityField } from '@/components/ui/CityField';
import { CitySolarNote } from '@/components/domain/CitySolarNote';
import { changeCity, changeHsp } from '@/lib/citySolar';
import { normProfileDescription } from '@/lib/glossary';
import {
    Badge,
    Button,
    Card,
    CheckboxField,
    DemoBadge,
    EmptyState,
    InputField,
    Modal,
    Pagination,
    SelectField,
    TextareaField,
} from '@/components/ui/Primitives';
import type { NormProfile, Paginated, Project, ProjectActivity, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { formatNumber, PROJECT_ACTIVITY_LABELS, PROJECT_STATUS_META } from '@/lib/format';

interface ProjectsIndexProps {
    projects: Paginated<Project>;
    clients: Array<{ id: number; name: string }>;
    normProfiles: NormProfile[];
    filters: { search: string; status: string; activity: string; show_archived?: boolean };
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

export default function ProjectsIndex({ projects, clients, normProfiles, filters }: ProjectsIndexProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [search, setSearch] = useState(filters.search);
    const [status, setStatus] = useState(filters.status);
    const [activity, setActivity] = useState(filters.activity);
    const [showArchived, setShowArchived] = useState(Boolean(filters.show_archived));
    const [modalOpen, setModalOpen] = useState(false);

    const form = useForm({
        client_id: clients[0]?.id ? String(clients[0].id) : '',
        norm_profile_id: normProfiles[0]?.id ? String(normProfiles[0].id) : '',
        name: '',
        description: '',
        status: 'in_study',
        activity: 'energy' as ProjectActivity,
        visibility: 'organization',
        country: 'RD Congo',
        city: '',
        address: '',
        latitude: '',
        longitude: '',
        altitude_m: '',
        site_hsp_annual: '',
        site_hsp_monthly_json: '' as number[] | '',
        site_temp_min_c: '',
        site_temp_max_c: '',
        solar_data_source: '',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('projects.store'), {
            onSuccess: () => {
                setModalOpen(false);
                form.reset();
            },
        });
    };

    const applyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(
            routeUrl('projects.index'),
            { search, status, activity, show_archived: showArchived ? '1' : '' },
            { preserveState: true }
        );
    };

    const resetFilters = () => {
        setSearch('');
        setStatus('');
        setActivity('');
        setShowArchived(false);
        router.get(routeUrl('projects.index'));
    };

    return (
        <AppLayout
            title="Projets & Études"
            subtitle="Gestion des projets multi-bâtiments, variantes de dimensionnement et archivage"
            actions={
                hasPermission(perms, 'projects.create') && (
                    <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Nouveau projet
                    </Button>
                )
            }
        >
            <Head title="Projets" />

            <Card className="p-4">
                <form onSubmit={applyFilters} className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="relative flex-1">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                            aria-hidden="true"
                        />
                        <input
                            type="text"
                            aria-label="Rechercher un projet"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par référence, nom ou ville…"
                            className="min-h-[38px] w-full rounded border border-border-strong bg-surface py-2 pr-3 pl-9 text-sm text-text placeholder:text-muted/70 focus:border-primary"
                        />
                    </div>
                    <select
                        aria-label="Filtrer par statut"
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className="min-h-[38px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-text focus:border-primary"
                    >
                        <option value="">Tous les statuts</option>
                        <option value="draft">Brouillon</option>
                        <option value="in_study">En étude</option>
                        <option value="quoted">Devisé</option>
                        <option value="approved">Approuvé</option>
                        <option value="archived">Archivé</option>
                    </select>
                    <select
                        aria-label="Filtrer par activité"
                        value={activity}
                        onChange={(e) => setActivity(e.target.value)}
                        className="min-h-[38px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-text focus:border-primary"
                    >
                        <option value="">Toutes les activités</option>
                        <option value="energy">Énergie</option>
                        <option value="low_voltage">Courants faibles</option>
                    </select>
                    <CheckboxField
                        label="Inclure les archives"
                        checked={showArchived}
                        onChange={(e) => setShowArchived(e.target.checked)}
                    />
                    <div className="flex gap-2">
                        <Button type="submit" variant="secondary">
                            Filtrer
                        </Button>
                        {(filters.search || filters.status || filters.activity || filters.show_archived) && (
                            <Button type="button" variant="ghost" onClick={resetFilters}>
                                Réinitialiser
                            </Button>
                        )}
                    </div>
                </form>
            </Card>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {projects.data.length === 0 ? (
                    <div className="md:col-span-2 xl:col-span-3">
                        <EmptyState
                            icon={FolderKanban}
                            title="Aucun projet trouvé"
                            description="Créez un nouveau projet ou élargissez vos filtres."
                            action={
                                hasPermission(perms, 'projects.create') && (
                                    <Button size="sm" onClick={() => setModalOpen(true)}>
                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                        Nouveau projet
                                    </Button>
                                )
                            }
                        />
                    </div>
                ) : (
                    projects.data.map((project) => {
                        const st = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.draft;
                        return (
                            <Card key={project.id} accentTop className="flex flex-col justify-between p-5">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-mono text-xs font-semibold text-primary">
                                                {project.reference}
                                            </span>
                                            {project.is_demo && <DemoBadge />}
                                            {project.activity !== 'energy' && (
                                                <Badge tone="accent">
                                                    {project.activity === 'mixed' ? 'Énergie + courants faibles' : 'Courants faibles'}
                                                </Badge>
                                            )}
                                            {project.visibility === 'private' && <Badge tone="neutral">Privé</Badge>}
                                        </div>
                                        <Badge tone={st.tone}>{st.label}</Badge>
                                    </div>
                                    <h3 className="mt-2 font-heading text-base font-bold text-text">{project.name}</h3>
                                    <p className="mt-1 text-xs text-muted">{project.client?.name ?? 'Client non défini'}</p>

                                    <div className="mt-3 space-y-1.5 border-t border-border pt-3 text-xs text-muted">
                                        <div className="flex items-center gap-1.5">
                                            <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                            <span>{[project.city, project.country].filter(Boolean).join(', ')}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                            <span className="tabular-nums">
                                                {formatNumber(project.buildings_count ?? 0, 0)} bâtiment(s)
                                                {project.activity !== 'low_voltage' && (
                                                    <>
                                                        {' '}· Norme{' '}
                                                        <strong className="font-mono text-text">
                                                            {project.norm_profile?.code ?? 'IEC'}
                                                        </strong>
                                                    </>
                                                )}
                                            </span>
                                        </div>
                                        {project.site_hsp_annual !== null && project.activity !== 'low_voltage' && (
                                            <div className="flex items-center gap-1.5">
                                                <Sun className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                                                <span className="font-mono text-text tabular-nums">
                                                    HSP {formatNumber(project.site_hsp_annual, 2)} h/j
                                                </span>
                                                <span className="truncate">({project.solar_data_source})</span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                                    <Link
                                        href={routeUrl('projects.show', project.id)}
                                        className="text-xs font-semibold text-primary hover:underline"
                                    >
                                        Ouvrir l&apos;étude →
                                    </Link>
                                    <a
                                        href={routeUrl('projects.export.excel', project.id)}
                                        className="font-mono text-xs text-muted hover:text-primary hover:underline"
                                    >
                                        Export Excel
                                    </a>
                                </div>
                            </Card>
                        );
                    })
                )}
            </div>

            <Pagination paginated={projects} />

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title="Nouveau projet"
                subtitle={
                    form.data.activity === 'low_voltage'
                        ? 'Caméras, contrôle d’accès, alarme, interphone, détection incendie, téléphonie, télédistribution.'
                        : "Si la HSP est renseignée, la source de données d'irradiance est obligatoire."
                }
                maxWidth="max-w-3xl"
            >
                {clients.length === 0 ? (
                    <EmptyState
                        icon={FolderKanban}
                        title="Créez d'abord un client"
                        description="Un projet est rattaché à un maître d'ouvrage ou une installation client."
                        action={
                            <Link href={routeUrl('clients.index')}>
                                <Button size="sm">Aller aux clients</Button>
                            </Link>
                        }
                    />
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <SelectField
                                label="Activité"
                                required
                                value={form.data.activity}
                                onChange={(e) => form.setData('activity', e.target.value as ProjectActivity)}
                                error={form.errors.activity}
                                className="sm:col-span-2"
                            >
                                {Object.entries(PROJECT_ACTIVITY_LABELS).map(([k, v]) => (
                                    <option key={k} value={k}>
                                        {v}
                                    </option>
                                ))}
                            </SelectField>
                            <SelectField
                                label="Client"
                                required
                                value={form.data.client_id}
                                onChange={(e) => form.setData('client_id', e.target.value)}
                                error={form.errors.client_id}
                            >
                                {clients.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </SelectField>
                            {form.data.activity !== 'low_voltage' && (
                            <SelectField
                                label="Profil normatif IEC"
                                hint={normProfileDescription(normProfiles.find((n) => String(n.id) === String(form.data.norm_profile_id)))}
                                value={form.data.norm_profile_id}
                                onChange={(e) => form.setData('norm_profile_id', e.target.value)}
                                error={form.errors.norm_profile_id}
                            >
                                {normProfiles.map((n) => (
                                    <option key={n.id} value={n.id}>
                                        {n.code} — {n.name} (éd. {n.edition_version ?? '2024'})
                                    </option>
                                ))}
                            </SelectField>
                            )}
                            <InputField
                                label="Nom du projet"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                error={form.errors.name}
                                className="sm:col-span-2"
                            />
                            <SelectField
                                label="Visibilité"
                                value={form.data.visibility}
                                onChange={(e) => form.setData('visibility', e.target.value)}
                                error={form.errors.visibility}
                            >
                                <option value="organization">Partagé dans l&apos;organisation</option>
                                <option value="private">Privé (usage personnel / créateur + admin)</option>
                            </SelectField>
                            <InputField
                                label="Pays"
                                required
                                value={form.data.country}
                                onChange={(e) => form.setData('country', e.target.value)}
                                error={form.errors.country}
                            />
                            <CityField
                                value={form.data.city}
                                onChange={(e) => {
                                    const city = e.target.value;
                                    form.setData((x) => changeCity(x, city, SOLAR_FIELDS, 'annual'));
                                }}
                                error={form.errors.city}
                            />
                            {form.data.activity !== 'low_voltage' && (
                                <>
                            <InputField
                                label="Altitude"
                                unit="m"
                                type="number"
                                value={form.data.altitude_m}
                                onChange={(e) => form.setData('altitude_m', e.target.value)}
                                error={form.errors.altitude_m}
                            />
                            <InputField
                                label="Latitude"
                                type="number"
                                step="0.0001"
                                value={form.data.latitude}
                                onChange={(e) => form.setData('latitude', e.target.value)}
                                error={form.errors.latitude}
                            />
                            <InputField
                                label="Longitude"
                                type="number"
                                step="0.0001"
                                value={form.data.longitude}
                                onChange={(e) => form.setData('longitude', e.target.value)}
                                error={form.errors.longitude}
                            />
                            <InputField
                                label="HSP annuelle du site"
                                unit="h/j"
                                type="number"
                                step="0.01"
                                value={form.data.site_hsp_annual}
                                onChange={(e) => {
                                    const hsp = e.target.value;
                                    form.setData((x) => changeHsp(x, hsp, SOLAR_FIELDS, 'annual'));
                                }}
                                error={form.errors.site_hsp_annual}
                            />
                            <InputField
                                label="Source données solaires"
                                value={form.data.solar_data_source}
                                onChange={(e) => form.setData('solar_data_source', e.target.value)}
                                error={form.errors.solar_data_source}
                                placeholder="Ex. PVGIS 5.2 / NASA POWER"
                            />
                            <InputField
                                label="Température min site"
                                unit="°C"
                                type="number"
                                step="0.5"
                                value={form.data.site_temp_min_c}
                                onChange={(e) => form.setData('site_temp_min_c', e.target.value)}
                                error={form.errors.site_temp_min_c}
                            />
                            <InputField
                                label="Température max site"
                                unit="°C"
                                type="number"
                                step="0.5"
                                value={form.data.site_temp_max_c}
                                onChange={(e) => form.setData('site_temp_max_c', e.target.value)}
                                error={form.errors.site_temp_max_c}
                            />
                                </>
                            )}
                        </div>
                        {form.data.activity !== 'low_voltage' && (
                            <CitySolarNote form={form.data} fields={SOLAR_FIELDS} basis="annual" onApply={(next) => form.setData(next)} />
                        )}
                        <TextareaField
                            label="Description / contexte technique"
                            rows={2}
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            error={form.errors.description}
                        />
                        <div className="flex justify-end gap-2 border-t border-border pt-4">
                            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                                Annuler
                            </Button>
                            <Button type="submit" loading={form.processing}>
                                Créer le projet
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </AppLayout>
    );
}
