import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, Download, FileSpreadsheet, Plus, Trash2 } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import {
    Badge,
    Button,
    Card,
    CheckboxField,
    ConfirmDialog,
    EmptyState,
    InputField,
    Modal,
    Pagination,
    SelectField,
} from '@/components/ui/Primitives';
import { QUOTATION_STATUS_META, formatDate, formatMoney, formatNumber } from '@/lib/format';
import type { Paginated, ProjectActivity, SharedPageProps } from '@/types';
import { hasPermission, routeUrl, salesListUrl } from '@/lib/ziggy';
import { DemoFilterNote } from '@/components/domain/DemoFilterNote';

interface QuotationSummary {
    id: number;
    reference: string;
    title: string;
    status: string;
    display_currency: 'USD' | 'CDF';
    exchange_rate_usd_cdf: number;
    total_ttc_usd: number;
    total_ttc_cdf: number;
    project?: { id: number; reference: string; name: string };
    client?: { id: number; name: string };
    sent_at: string | null;
    updated_at: string;
}

/** Intitulé proposé selon l'activité du projet. */
const DEFAULT_TITLES: Record<ProjectActivity, string> = {
    energy: 'Devis Fourniture & Installation Solaire',
    low_voltage: 'Devis Fourniture & Installation Courants faibles',
    mixed: 'Devis Fourniture & Installation Solaire et Courants faibles',
};

export default function QuotationsIndex({
    quotations,
    filters,
    projects,
    latestRate,
}: {
    quotations: Paginated<QuotationSummary>;
    filters: { status: string; without_demo: boolean };
    projects: Array<{ id: number; reference: string; name: string; activity: ProjectActivity }>;
    latestRate: number;
}) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const canManage = hasPermission(perms, 'quotations.manage');

    const [modalOpen, setModalOpen] = useState(false);
    const [deleting, setDeleting] = useState<QuotationSummary | null>(null);

    const form = useForm({
        project_id: projects[0]?.id ? String(projects[0].id) : '',
        title: DEFAULT_TITLES[projects[0]?.activity ?? 'energy'],
        display_currency: 'USD' as 'USD' | 'CDF',
        exchange_rate_usd_cdf: String(latestRate),
        labor_cost_usd: '1200',
        transport_cost_usd: '350',
        margin_pct: '15',
        discount_pct: '0',
        tax_pct: '16',
        auto_populate_bom: true,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('quotations.store'), {
            onSuccess: () => setModalOpen(false),
        });
    };

    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(routeUrl('quotations.destroy', deleting.id), {
            onFinish: () => setDeleting(null),
        });
    };

    return (
        <AppLayout
            title="Devis USD / CDF"
            subtitle="Chiffrage commercial multi-devises alimenté par la nomenclature (BOM) des études"
            actions={
                canManage && (
                    <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
                        <Plus className="h-4 w-4" />
                        Nouveau devis
                    </Button>
                )
            }
        >
            <Head title="Devis USD / CDF" />

            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <DemoFilterNote active={filters.without_demo} href={salesListUrl('quotations.index', { status: filters.status })} />
                <div className="ml-auto w-56">
                    <SelectField
                        label="Statut"
                        value={filters.status}
                        onChange={(e) =>
                            router.get(
                                salesListUrl('quotations.index', { status: e.target.value, withoutDemo: filters.without_demo }),
                                {},
                                { preserveState: true }
                            )
                        }
                    >
                        <option value="">Tous</option>
                        {Object.entries(QUOTATION_STATUS_META).map(([k, v]) => (
                            <option key={k} value={k}>
                                {v.label}
                            </option>
                        ))}
                    </SelectField>
                </div>
            </div>

            <Card className="overflow-hidden" accentTop>
                <div className="overflow-x-auto">
                    {quotations.data.length === 0 ? (
                        <div className="p-6">
                            <EmptyState
                                icon={FileSpreadsheet}
                                title={filters.status || filters.without_demo ? 'Aucun devis ne correspond à ce filtre' : 'Aucun devis enregistré'}
                                description="Créez un devis multi-devises USD/CDF et pré-remplissez automatiquement la nomenclature depuis vos études."
                                action={
                                    canManage && projects.length > 0 && (
                                        <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
                                            <Plus className="h-4 w-4" />
                                            Créer un devis
                                        </Button>
                                    )
                                }
                            />
                        </div>
                    ) : (
                        <table className="min-w-full divide-y divide-border text-sm">
                            <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                                <tr>
                                    <th className="px-5 py-3">Référence</th>
                                    <th className="px-5 py-3">Projet & Client</th>
                                    <th className="px-5 py-3">Statut</th>
                                    <th className="px-5 py-3 text-right">Total TTC (USD)</th>
                                    <th className="px-5 py-3 text-right">Total TTC (CDF)</th>
                                    <th className="px-5 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {quotations.data.map((q) => {
                                    const st = QUOTATION_STATUS_META[q.status] ?? { label: q.status, tone: 'neutral' as const };
                                    return (
                                        <tr key={q.id} className="hover:bg-surface-raised/60">
                                            <td className="px-5 py-3.5">
                                                <div className="font-mono text-xs font-semibold text-primary">{q.reference}</div>
                                                <div className="font-medium text-text">{q.title}</div>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-muted">
                                                <div className="font-medium text-text">
                                                    {q.project?.reference} — {q.project?.name}
                                                </div>
                                                <div>{q.client?.name ?? '—'}</div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <Badge tone={st.tone}>{st.label}</Badge>
                                                {q.status === 'sent' && q.sent_at && (
                                                    <div className="mt-1 text-xs text-muted">le {formatDate(q.sent_at)}</div>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-mono font-semibold text-text tabular-nums">
                                                {formatMoney(q.total_ttc_usd, 'USD')}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-mono text-xs text-text tabular-nums">
                                                <div>{formatMoney(q.total_ttc_cdf, 'CDF')}</div>
                                                <div className="text-[10px] text-muted">
                                                    1 USD = {formatNumber(q.exchange_rate_usd_cdf, 0)} CDF
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <a href={routeUrl('quotations.export.excel', q.id)}>
                                                        <Button variant="ghost" size="sm" title="Exporter en Excel (.xls)">
                                                            <Download className="h-3.5 w-3.5" />
                                                            XLS
                                                        </Button>
                                                    </a>
                                                    <Link href={routeUrl('quotations.show', q.id)}>
                                                        <Button variant="secondary" size="sm">
                                                            Ouvrir <ArrowRight className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </Link>
                                                    {canManage && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => setDeleting(q)}
                                                            aria-label={`Supprimer ${q.reference}`}
                                                            title="Supprimer"
                                                            className="text-danger hover:text-danger"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
                {quotations.last_page > 1 && (
                    <div className="px-5 pb-4">
                        <Pagination paginated={quotations} />
                    </div>
                )}
            </Card>

            <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Créer un devis USD / CDF">
                <form onSubmit={submit} className="space-y-4">
                    <SelectField
                        label="Projet"
                        required
                        value={form.data.project_id}
                        onChange={(e) => {
                            const next = projects.find((p) => String(p.id) === e.target.value);
                            // Un intitulé tapé à la main est conservé.
                            const isDefault = Object.values(DEFAULT_TITLES).includes(form.data.title);
                            form.setData({
                                ...form.data,
                                project_id: e.target.value,
                                title: next && isDefault ? DEFAULT_TITLES[next.activity] : form.data.title,
                            });
                        }}
                        error={form.errors.project_id}
                    >
                        {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.reference} — {p.name}
                            </option>
                        ))}
                    </SelectField>
                    <InputField
                        label="Intitulé du devis"
                        required
                        value={form.data.title}
                        onChange={(e) => form.setData('title', e.target.value)}
                        error={form.errors.title}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <SelectField
                            label="Devise principale d'affichage"
                            value={form.data.display_currency}
                            onChange={(e) => form.setData('display_currency', e.target.value as 'USD' | 'CDF')}
                        >
                            <option value="USD">USD ($)</option>
                            <option value="CDF">Franc Congolais (CDF)</option>
                        </SelectField>
                        <InputField
                            label="Taux USD → CDF figé"
                            type="number"
                            step="1"
                            required
                            value={form.data.exchange_rate_usd_cdf}
                            onChange={(e) => form.setData('exchange_rate_usd_cdf', e.target.value)}
                            error={form.errors.exchange_rate_usd_cdf}
                        />
                        <InputField
                            label="Main-d'œuvre (USD)"
                            type="number"
                            step="10"
                            value={form.data.labor_cost_usd}
                            onChange={(e) => form.setData('labor_cost_usd', e.target.value)}
                            error={form.errors.labor_cost_usd}
                        />
                        <InputField
                            label="Transport / Logistique (USD)"
                            type="number"
                            step="10"
                            value={form.data.transport_cost_usd}
                            onChange={(e) => form.setData('transport_cost_usd', e.target.value)}
                            error={form.errors.transport_cost_usd}
                        />
                        <InputField
                            label="Marge (%)"
                            type="number"
                            step="0.5"
                            value={form.data.margin_pct}
                            onChange={(e) => form.setData('margin_pct', e.target.value)}
                            error={form.errors.margin_pct}
                        />
                        <InputField
                            label="Remise (%)"
                            type="number"
                            step="0.5"
                            value={form.data.discount_pct}
                            onChange={(e) => form.setData('discount_pct', e.target.value)}
                            error={form.errors.discount_pct}
                        />
                        <InputField
                            label="TVA / Taxe (%)"
                            type="number"
                            step="0.5"
                            value={form.data.tax_pct}
                            onChange={(e) => form.setData('tax_pct', e.target.value)}
                            error={form.errors.tax_pct}
                        />
                    </div>
                    <CheckboxField
                        label="Pré-remplir la nomenclature (BOM)"
                        hint="Importe automatiquement les quantités issues des études du projet (solaire et courants faibles). Un article sans prix reste à 0."
                        checked={form.data.auto_populate_bom}
                        onChange={(e) => form.setData('auto_populate_bom', e.target.checked)}
                    />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Générer le devis
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleting)}
                onClose={() => setDeleting(null)}
                onConfirm={confirmDelete}
                title="Supprimer ce devis ?"
                message={deleting ? `Le devis ${deleting.reference} (${deleting.title}) sera archivé / supprimé.` : ''}
                confirmLabel="Supprimer"
                tone="danger"
            />
        </AppLayout>
    );
}
