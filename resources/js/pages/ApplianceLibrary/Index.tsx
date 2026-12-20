import React, { useMemo, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import { Pencil, Plus, Search, Trash2 } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, ConfirmDialog, EmptyState, InputField, Modal, SelectField, TextareaField } from '@/components/ui/Primitives';
import type { ApplianceTemplate } from '@/types';
import { APPLIANCE_CATEGORY_LABELS, formatNumber } from '@/lib/format';
import { TERMS, describeOption } from '@/lib/glossary';
import { routeUrl } from '@/lib/ziggy';

const PERIOD_LABELS: Record<ApplianceTemplate['period'], string> = { day: 'Journée', night: 'Soir / nuit', all: 'Jour et nuit' };
const PRIORITY_LABELS: Record<ApplianceTemplate['priority'], string> = { critical: 'Critique', normal: 'Normale', deferrable: 'Délestable' };

const norm = (s: string) =>
    s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

type FormData = {
    name: string;
    category: string;
    load_type: 'AC' | 'DC';
    rated_power_w: string;
    power_factor: string;
    startup_factor: string;
    daily_hours: string;
    utilization_factor: string;
    period: ApplianceTemplate['period'];
    priority: ApplianceTemplate['priority'];
    notes: string;
};

const EMPTY: FormData = {
    name: '',
    category: 'other',
    load_type: 'AC',
    rated_power_w: '',
    power_factor: '0.9',
    startup_factor: '1',
    daily_hours: '',
    utilization_factor: '1',
    period: 'all',
    priority: 'normal',
    notes: '',
};

export default function ApplianceLibraryIndex({ templates, canCreate }: { templates: ApplianceTemplate[]; canCreate: boolean }) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<ApplianceTemplate | null>(null);
    const [deleting, setDeleting] = useState<ApplianceTemplate | null>(null);
    const form = useForm<FormData>(EMPTY);

    const filtered = useMemo(() => {
        const q = norm(query.trim());
        return templates.filter((t) => (!category || t.category === category) && (!q || norm(t.name).includes(q)));
    }, [templates, query, category]);

    const openCreate = () => {
        setEditing(null);
        form.setData(EMPTY);
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (t: ApplianceTemplate) => {
        setEditing(t);
        form.setData({
            name: t.name,
            category: t.category,
            load_type: t.load_type,
            rated_power_w: String(t.rated_power_w),
            power_factor: String(t.power_factor),
            startup_factor: String(t.startup_factor),
            daily_hours: String(t.daily_hours),
            utilization_factor: String(t.utilization_factor),
            period: t.period,
            priority: t.priority,
            notes: t.notes ?? '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const done = { preserveScroll: true, onSuccess: () => setModalOpen(false) };
        if (editing) {
            form.put(routeUrl('appliance-library.update', editing.id), done);
        } else {
            form.post(routeUrl('appliance-library.store'), done);
        }
    };

    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(routeUrl('appliance-library.destroy', deleting.id), {
            preserveScroll: true,
            onFinish: () => setDeleting(null),
        });
    };

    const set = (key: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        form.setData({ ...form.data, [key]: e.target.value });

    return (
        <AppLayout
            title="Bibliothèque d’appareils"
            subtitle="Appareils types à sélectionner dans le bilan énergétique et le dimensionnement rapide"
            actions={
                canCreate && (
                    <Button variant="primary" size="sm" onClick={openCreate}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Ajouter un appareil
                    </Button>
                )
            }
        >
            <Head title="Bibliothèque d’appareils" />

            <p className="mb-4 max-w-3xl text-sm text-muted">
                Les valeurs sont un point de départ indicatif. Après sélection dans une étude, ajustez la puissance à la plaque signalétique
                et la durée à l’usage réel. Modifier un appareil ici ne change pas les bilans déjà saisis.
            </p>

            <Card className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <label className="relative flex-1">
                        <span className="sr-only">Rechercher</span>
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Rechercher un appareil"
                            className="w-full rounded border border-border-strong bg-surface py-2 pr-3 pl-9 text-sm text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                        />
                    </label>
                    <div className="sm:w-64">
                        <SelectField label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)}>
                            <option value="">Toutes catégories</option>
                            {Object.entries(APPLIANCE_CATEGORY_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </SelectField>
                    </div>
                </div>
            </Card>

            <Card className="mt-5 overflow-hidden">
                <div className="sc-scroll-x overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-surface-raised text-left text-xs font-semibold tracking-wide text-muted uppercase">
                            <tr>
                                <th className="px-4 py-3">Appareil</th>
                                <th className="px-4 py-3">Catégorie</th>
                                <th className="px-4 py-3 text-right">Puissance</th>
                                <th className="px-4 py-3 text-right">Durée</th>
                                <th className="px-4 py-3 text-right" title={TERMS.utilization_factor}>
                                    ku
                                </th>
                                <th className="px-4 py-3 text-right" title={TERMS.startup_factor}>
                                    Démarrage ×
                                </th>
                                <th className="px-4 py-3">Période</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-surface">
                            {filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="p-6">
                                        <EmptyState icon={Search} title="Aucun appareil" description="Modifiez la recherche ou ajoutez un appareil." />
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((t) => (
                                    <tr key={t.id} className="hover:bg-surface-raised">
                                        <td className="px-4 py-2.5">
                                            <div className="font-medium text-text">{t.name}</div>
                                            <div className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-muted">
                                                {t.load_type === 'DC' && <Badge tone="info">Courant continu</Badge>}
                                                {t.priority !== 'normal' && <Badge tone={t.priority === 'critical' ? 'warning' : 'neutral'}>{PRIORITY_LABELS[t.priority]}</Badge>}
                                                {t.organization_id != null && <Badge tone="neutral">Ajouté par votre équipe</Badge>}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5 text-muted">{APPLIANCE_CATEGORY_LABELS[t.category] ?? t.category}</td>
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(t.rated_power_w, 0)} W</td>
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(t.daily_hours, 2)} h/j</td>
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(t.utilization_factor, 2)}</td>
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(t.startup_factor, 1)}</td>
                                        <td className="px-4 py-2.5 text-muted">{PERIOD_LABELS[t.period]}</td>
                                        <td className="px-4 py-2.5 text-right">
                                            {t.can_manage && (
                                                <div className="inline-flex gap-1">
                                                    <Button variant="ghost" size="sm" onClick={() => openEdit(t)} aria-label={`Modifier ${t.name}`} title="Modifier">
                                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setDeleting(t)}
                                                        aria-label={`Retirer ${t.name}`}
                                                        title="Retirer"
                                                        className="text-danger hover:bg-danger-soft hover:text-danger"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                <p className="border-t border-border px-4 py-2 text-xs text-muted">
                    {filtered.length} appareil{filtered.length > 1 ? 's' : ''} sur {templates.length}
                </p>
            </Card>

            <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Modifier « ${editing.name} »` : 'Ajouter un appareil à la bibliothèque'} maxWidth="max-w-3xl">
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <InputField label="Désignation" required value={form.data.name} onChange={set('name')} error={form.errors.name} placeholder="Ex. Congélateur coffre 300 L" />
                        <SelectField label="Catégorie" value={form.data.category} onChange={set('category')} error={form.errors.category}>
                            {Object.entries(APPLIANCE_CATEGORY_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </SelectField>
                        <InputField label="Puissance nominale (W)" type="number" step="0.1" required value={form.data.rated_power_w} onChange={set('rated_power_w')} error={form.errors.rated_power_w} />
                        <InputField label="Durée d’utilisation (h/j)" type="number" step="0.05" required value={form.data.daily_hours} onChange={set('daily_hours')} error={form.errors.daily_hours} />
                        <SelectField label="Type de courant" hint={describeOption('load_type', form.data.load_type)} value={form.data.load_type} onChange={set('load_type')}>
                            <option value="AC">AC (courant alternatif)</option>
                            <option value="DC">DC (courant continu)</option>
                        </SelectField>
                        <SelectField label="Période d’utilisation" value={form.data.period} onChange={set('period')}>
                            {Object.entries(PERIOD_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </SelectField>
                        <InputField label="Facteur de puissance cos(φ)" hint={TERMS.power_factor} type="number" step="0.01" required value={form.data.power_factor} onChange={set('power_factor')} error={form.errors.power_factor} />
                        <InputField label="Facteur de démarrage (k démarrage)" hint={TERMS.startup_factor} type="number" step="0.1" required value={form.data.startup_factor} onChange={set('startup_factor')} error={form.errors.startup_factor} />
                        <InputField label="Facteur d’utilisation (ku)" hint={TERMS.utilization_factor} type="number" step="0.05" required value={form.data.utilization_factor} onChange={set('utilization_factor')} error={form.errors.utilization_factor} />
                        <SelectField label="Priorité" hint={describeOption('priority', form.data.priority)} value={form.data.priority} onChange={set('priority')}>
                            {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </SelectField>
                    </div>
                    <TextareaField label="Note (source, hypothèse)" rows={2} value={form.data.notes} onChange={set('notes')} error={form.errors.notes} />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {editing ? 'Mettre à jour' : 'Ajouter'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                onConfirm={confirmDelete}
                title="Retirer l’appareil"
                message={deleting ? `Retirer « ${deleting.name} » de la bibliothèque ? Les bilans déjà saisis ne sont pas modifiés.` : ''}
                confirmLabel="Retirer"
            />
        </AppLayout>
    );
}
