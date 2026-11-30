import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, FolderKanban, MapPin, Plus, Search, Sun } from 'lucide-react';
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
import type { NormProfile, Paginated, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface ProjectsIndexProps {
    projects: Paginated<Project>;
    clients: Array<{ id: number; name: string }>;
    normProfiles: NormProfile[];
    filters: { search: string; status: string };
}

const statusBadges: Record<Project['status'], { label: string; tone: 'slate' | 'blue' | 'amber' | 'emerald' }> = {
    draft: { label: 'Brouillon', tone: 'slate' },
    in_study: { label: 'En étude', tone: 'blue' },
    quoted: { label: 'Devis émis', tone: 'amber' },
    approved: { label: 'Validé', tone: 'emerald' },
    archived: { label: 'Archivé', tone: 'slate' },
};

export default function ProjectsIndex({ projects, clients, normProfiles, filters }: ProjectsIndexProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [search, setSearch] = useState(filters.search);
    const [statusFilter, setStatusFilter] = useState(filters.status);
    const [modalOpen, setModalOpen] = useState(false);

    const form = useForm({
        client_id: clients[0]?.id ? String(clients[0].id) : '',
        norm_profile_id: normProfiles[0]?.id ? String(normProfiles[0].id) : '',
        name: '',
        description: '',
        status: 'draft' as Project['status'],
        country: 'RD Congo',
        city: '',
        address: '',
        latitude: '',
        longitude: '',
        altitude_m: '',
        site_hsp_annual: '',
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
        router.get(routeUrl('projects.index'), { search, status: statusFilter }, { preserveState: true });
    };

    return (
        <AppLayout
            title="Projets & Bâtiments"
            subtitle="Chaque projet regroupe un ou plusieurs bâtiments avec leur propre étude solaire et électrique"
            actions={
                hasPermission(perms, 'projects.create') && (
                    <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
                        <Plus className="h-4 w-4" />
                        Nouveau projet
                    </Button>
                )
            }
        >
            <Head title="Projets" />

            <Card className="p-4">
                <form onSubmit={applyFilters} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par référence, titre ou ville..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                        />
                    </div>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                    >
                        <option value="">Tous les statuts</option>
                        <option value="draft">Brouillon</option>
                        <option value="in_study">En étude</option>
                        <option value="quoted">Devis émis</option>
                        <option value="approved">Validé</option>
                        <option value="archived">Archivé</option>
                    </select>
                    <Button type="submit" variant="secondary">
                        Filtrer
                    </Button>
                </form>
            </Card>

            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {projects.data.length === 0 ? (
                    <Card className="col-span-full p-12 text-center text-slate-500">
                        <FolderKanban className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                        Aucun projet trouvé. Créez d&apos;abord un client si nécessaire puis lancez votre premier projet.
                    </Card>
                ) : (
                    projects.data.map((project) => {
                        const st = statusBadges[project.status];
                        return (
                            <Card key={project.id} className="flex flex-col justify-between p-5 transition hover:border-amber-300">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="font-mono text-xs font-semibold text-amber-700">
                                            {project.reference}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {project.is_demo && <DemoBadge />}
                                            <Badge tone={st.tone}>{st.label}</Badge>
                                        </div>
                                    </div>
                                    <h3 className="mt-2 text-base font-semibold text-slate-900">{project.name}</h3>
                                    <p className="mt-0.5 text-xs text-slate-500">{project.client?.name}</p>

                                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                                        <div className="flex items-center gap-1.5">
                                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                            <span>{[project.city, project.country].filter(Boolean).join(', ')}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Sun className="h-3.5 w-3.5 text-amber-500" />
                                            <span className="tabular-nums">
                                                HSP :{' '}
                                                {project.site_hsp_annual
                                                    ? `${project.site_hsp_annual} h/j`
                                                    : 'Non renseignée'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                                    <span className="text-xs font-medium text-slate-700 tabular-nums">
                                        {project.buildings_count ?? 0} bâtiment(s)
                                    </span>
                                    <Link
                                        href={routeUrl('projects.show', project.id)}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
                                    >
                                        Ouvrir l&apos;étude
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Link>
                                </div>
                            </Card>
                        );
                    })
                )}
            </div>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title="Créer un nouveau projet"
                subtitle="Renseignez la localisation et la source documentée des données solaires si disponibles."
                maxWidth="max-w-3xl"
            >
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField
                            label="Client"
                            required
                            value={form.data.client_id}
                            onChange={(e) => form.setData('client_id', e.target.value)}
                            error={form.errors.client_id}
                        >
                            <option value="">Sélectionner un client...</option>
                            {clients.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </SelectField>

                        <SelectField
                            label="Profil normatif IEC"
                            value={form.data.norm_profile_id}
                            onChange={(e) => form.setData('norm_profile_id', e.target.value)}
                            error={form.errors.norm_profile_id}
                        >
                            <option value="">Aucun profil sélectionné</option>
                            {normProfiles.map((n) => (
                                <option key={n.id} value={n.id}>
                                    {n.code} — {n.name}
                                </option>
                            ))}
                        </SelectField>

                        <InputField
                            label="Intitulé du projet"
                            required
                            className="sm:col-span-2"
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            error={form.errors.name}
                            placeholder="Ex. Centrale hybride PV 30 kWc — Usine agroalimentaire"
                        />

                        <InputField
                            label="Pays"
                            required
                            value={form.data.country}
                            onChange={(e) => form.setData('country', e.target.value)}
                            error={form.errors.country}
                        />
                        <InputField
                            label="Ville"
                            value={form.data.city}
                            onChange={(e) => form.setData('city', e.target.value)}
                            error={form.errors.city}
                        />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 text-xs font-semibold text-slate-800 uppercase">
                            Données météorologiques & solaires du site (source obligatoire si HSP saisie)
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <InputField
                                label="HSP moyenne (h/j)"
                                type="number"
                                step="0.01"
                                value={form.data.site_hsp_annual}
                                onChange={(e) => form.setData('site_hsp_annual', e.target.value)}
                                error={form.errors.site_hsp_annual}
                                placeholder="Ex. 4.85"
                            />
                            <InputField
                                label="T min ambiante (°C)"
                                type="number"
                                step="0.5"
                                value={form.data.site_temp_min_c}
                                onChange={(e) => form.setData('site_temp_min_c', e.target.value)}
                                error={form.errors.site_temp_min_c}
                                placeholder="Ex. 14"
                            />
                            <InputField
                                label="T max ambiante (°C)"
                                type="number"
                                step="0.5"
                                value={form.data.site_temp_max_c}
                                onChange={(e) => form.setData('site_temp_max_c', e.target.value)}
                                error={form.errors.site_temp_max_c}
                                placeholder="Ex. 38"
                            />
                            <InputField
                                label="Source des données solaires"
                                className="sm:col-span-3"
                                value={form.data.solar_data_source}
                                onChange={(e) => form.setData('solar_data_source', e.target.value)}
                                error={form.errors.solar_data_source}
                                placeholder="Ex. PVGIS 5.2 (SARAH2) / NASA POWER / Relevé station locale"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Créer le projet
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
