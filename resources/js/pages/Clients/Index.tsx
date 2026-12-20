import React, { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Pencil, Plus, Search, Trash2, Users } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { CityField, countryOfCity } from '@/components/ui/CityField';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    DemoBadge,
    EmptyState,
    InputField,
    Modal,
    Pagination,
    SelectField,
    TextareaField,
} from '@/components/ui/Primitives';
import type { Client, Paginated, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { formatNumber } from '@/lib/format';

interface ClientsPageProps {
    clients: Paginated<Client>;
    filters: { search: string; type: string };
}

const typeLabels: Record<Client['type'], string> = {
    individual: 'Particulier',
    company: 'Entreprise',
    institution: 'Institution',
};

export default function ClientsIndex({ clients, filters }: ClientsPageProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [search, setSearch] = useState(filters.search);
    const [typeFilter, setTypeFilter] = useState(filters.type);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Client | null>(null);
    const [confirmTarget, setConfirmTarget] = useState<Client | null>(null);

    const form = useForm({
        type: 'company' as Client['type'],
        name: '',
        contact_name: '',
        email: '',
        phone: '',
        tax_id: '',
        address: '',
        city: '',
        country: 'RD Congo',
        notes: '',
    });

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (client: Client) => {
        setEditing(client);
        form.setData({
            type: client.type,
            name: client.name,
            contact_name: client.contact_name ?? '',
            email: client.email ?? '',
            phone: client.phone ?? '',
            tax_id: client.tax_id ?? '',
            address: client.address ?? '',
            city: client.city ?? '',
            country: client.country,
            notes: client.notes ?? '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(routeUrl('clients.update', editing.id), {
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post(routeUrl('clients.store'), {
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const applyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(routeUrl('clients.index'), { search, type: typeFilter }, { preserveState: true });
    };

    const resetFilters = () => {
        setSearch('');
        setTypeFilter('');
        router.get(routeUrl('clients.index'));
    };

    const confirmArchive = () => {
        if (!confirmTarget) return;
        router.delete(routeUrl('clients.destroy', confirmTarget.id), {
            onFinish: () => setConfirmTarget(null),
        });
    };

    return (
        <AppLayout
            title="Clients"
            subtitle="Gestion des maîtres d'ouvrage (particuliers, entreprises et institutions)"
            actions={
                hasPermission(perms, 'clients.create') && (
                    <Button variant="primary" size="sm" onClick={openCreate}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Nouveau client
                    </Button>
                )
            }
        >
            <Head title="Clients" />

            <Card className="p-4">
                <form onSubmit={applyFilters} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="relative flex-1">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                            aria-hidden="true"
                        />
                        <input
                            type="text"
                            aria-label="Rechercher un client"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par nom, contact, e-mail ou ville…"
                            className="min-h-[38px] w-full rounded border border-border-strong bg-surface py-2 pr-3 pl-9 text-sm text-text placeholder:text-muted/70 focus:border-primary"
                        />
                    </div>
                    <select
                        aria-label="Filtrer par type de client"
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="min-h-[38px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-text focus:border-primary"
                    >
                        <option value="">Tous les types</option>
                        <option value="individual">Particulier</option>
                        <option value="company">Entreprise</option>
                        <option value="institution">Institution</option>
                    </select>
                    <div className="flex gap-2">
                        <Button type="submit" variant="secondary">
                            Filtrer
                        </Button>
                        {(filters.search || filters.type) && (
                            <Button type="button" variant="ghost" onClick={resetFilters}>
                                Réinitialiser
                            </Button>
                        )}
                    </div>
                </form>
            </Card>

            <Card className="mt-5 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border text-sm">
                        <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                            <tr>
                                <th className="px-5 py-3">Client</th>
                                <th className="px-5 py-3">Type</th>
                                <th className="px-5 py-3">Contact</th>
                                <th className="px-5 py-3">Localisation</th>
                                <th className="px-5 py-3 text-right">Projets</th>
                                <th className="px-5 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-surface">
                            {clients.data.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-6">
                                        <EmptyState
                                            icon={Users}
                                            title="Aucun client trouvé"
                                            description="Créez un client ou ajustez vos critères de recherche."
                                            action={
                                                hasPermission(perms, 'clients.create') && (
                                                    <Button size="sm" onClick={openCreate}>
                                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                                        Nouveau client
                                                    </Button>
                                                )
                                            }
                                        />
                                    </td>
                                </tr>
                            ) : (
                                clients.data.map((client) => (
                                    <tr key={client.id} className="hover:bg-bg/60">
                                        <td className="px-5 py-3.5">
                                            <div className="flex flex-wrap items-center gap-2 font-medium text-text">
                                                <span>{client.name}</span>
                                                {client.is_demo && <DemoBadge />}
                                            </div>
                                            {client.tax_id && (
                                                <div className="font-mono text-xs text-muted">ID : {client.tax_id}</div>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <Badge tone="neutral">{typeLabels[client.type]}</Badge>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-muted">
                                            <div className="font-medium text-text">{client.contact_name ?? '—'}</div>
                                            <div>{client.email ?? client.phone ?? '—'}</div>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-muted">
                                            {[client.city, client.country].filter(Boolean).join(', ')}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono font-semibold text-text tabular-nums">
                                            {formatNumber(client.projects_count ?? 0, 0)}
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            <div className="inline-flex items-center gap-1">
                                                {hasPermission(perms, 'clients.update') && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openEdit(client)}
                                                        aria-label={`Modifier ${client.name}`}
                                                        title="Modifier"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                )}
                                                {hasPermission(perms, 'clients.delete') && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setConfirmTarget(client)}
                                                        aria-label={`Archiver ${client.name}`}
                                                        title="Archiver"
                                                        className="text-danger hover:bg-danger-soft hover:text-danger"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="px-5 pb-4">
                    <Pagination paginated={clients} />
                </div>
            </Card>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? 'Modifier le client' : 'Nouveau client'}
                subtitle="Toutes les données sont cloisonnées à votre organisation."
            >
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField
                            label="Type de client"
                            required
                            value={form.data.type}
                            onChange={(e) => form.setData('type', e.target.value as Client['type'])}
                            error={form.errors.type}
                        >
                            <option value="company">Entreprise</option>
                            <option value="institution">Institution</option>
                            <option value="individual">Particulier</option>
                        </SelectField>
                        <InputField
                            label="Nom / Raison sociale"
                            required
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            error={form.errors.name}
                        />
                        <InputField
                            label="Nom du contact"
                            value={form.data.contact_name}
                            onChange={(e) => form.setData('contact_name', e.target.value)}
                            error={form.errors.contact_name}
                        />
                        <InputField
                            label="E-mail"
                            type="email"
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            error={form.errors.email}
                        />
                        <InputField
                            label="Téléphone"
                            value={form.data.phone}
                            onChange={(e) => form.setData('phone', e.target.value)}
                            error={form.errors.phone}
                        />
                        <InputField
                            label="Identifiant fiscal / RCCM"
                            value={form.data.tax_id}
                            onChange={(e) => form.setData('tax_id', e.target.value)}
                            error={form.errors.tax_id}
                        />
                        <CityField
                            value={form.data.city}
                            onChange={(e) => {
                                const city = e.target.value;
                                form.setData((x) => ({ ...x, city, country: countryOfCity(city) ?? x.country }));
                            }}
                            error={form.errors.city}
                        />
                        <InputField
                            label="Pays"
                            required
                            value={form.data.country}
                            onChange={(e) => form.setData('country', e.target.value)}
                            error={form.errors.country}
                        />
                    </div>
                    <InputField
                        label="Adresse"
                        value={form.data.address}
                        onChange={(e) => form.setData('address', e.target.value)}
                        error={form.errors.address}
                    />
                    <TextareaField
                        label="Notes"
                        rows={2}
                        value={form.data.notes}
                        onChange={(e) => form.setData('notes', e.target.value)}
                        error={form.errors.notes}
                    />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {editing ? 'Enregistrer' : 'Créer le client'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={confirmTarget !== null}
                onClose={() => setConfirmTarget(null)}
                onConfirm={confirmArchive}
                title="Archiver le client"
                message={
                    confirmTarget
                        ? `Confirmez-vous l'archivage de « ${confirmTarget.name} » ? Les clients liés à des projets actifs sont protégés.`
                        : ''
                }
                confirmLabel="Archiver"
            />
        </AppLayout>
    );
}
