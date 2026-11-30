import React, { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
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
import type { Client, Paginated, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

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

    const archiveClient = (client: Client) => {
        if (!window.confirm(`Archiver le client "${client.name}" ?`)) return;
        router.delete(routeUrl('clients.destroy', client.id));
    };

    return (
        <AppLayout
            title="Clients"
            subtitle="Gestion des maîtres d'ouvrage (particuliers, entreprises et institutions)"
            actions={
                hasPermission(perms, 'clients.create') && (
                    <Button variant="accent" size="sm" onClick={openCreate}>
                        <Plus className="h-4 w-4" />
                        Nouveau client
                    </Button>
                )
            }
        >
            <Head title="Clients" />

            <Card className="p-4">
                <form onSubmit={applyFilters} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par nom, contact, email ou ville..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                        />
                    </div>
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                    >
                        <option value="">Tous les types</option>
                        <option value="individual">Particulier</option>
                        <option value="company">Entreprise</option>
                        <option value="institution">Institution</option>
                    </select>
                    <Button type="submit" variant="secondary">
                        Filtrer
                    </Button>
                </form>
            </Card>

            <Card className="mt-5 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                            <tr>
                                <th className="px-5 py-3">Client</th>
                                <th className="px-5 py-3">Type</th>
                                <th className="px-5 py-3">Contact</th>
                                <th className="px-5 py-3">Localisation</th>
                                <th className="px-5 py-3 text-right">Projets</th>
                                <th className="px-5 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {clients.data.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                                        <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                                        Aucun client trouvé.
                                    </td>
                                </tr>
                            ) : (
                                clients.data.map((client) => (
                                    <tr key={client.id} className="hover:bg-slate-50/70">
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-center gap-2 font-medium text-slate-900">
                                                <span>{client.name}</span>
                                                {client.is_demo && <DemoBadge />}
                                            </div>
                                            {client.tax_id && (
                                                <div className="font-mono text-xs text-slate-400">ID: {client.tax_id}</div>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <Badge tone="slate">{typeLabels[client.type]}</Badge>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-slate-600">
                                            <div className="font-medium text-slate-800">{client.contact_name ?? '—'}</div>
                                            <div>{client.email ?? client.phone ?? '—'}</div>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-slate-600">
                                            {[client.city, client.country].filter(Boolean).join(', ')}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-800 tabular-nums">
                                            {client.projects_count ?? 0}
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            <div className="inline-flex items-center gap-1">
                                                {hasPermission(perms, 'clients.update') && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openEdit(client)}
                                                        title="Modifier"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </Button>
                                                )}
                                                {hasPermission(perms, 'clients.delete') && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => archiveClient(client)}
                                                        title="Archiver"
                                                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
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
                        <InputField
                            label="Ville"
                            value={form.data.city}
                            onChange={(e) => form.setData('city', e.target.value)}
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
                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {editing ? 'Enregistrer' : 'Créer le client'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
