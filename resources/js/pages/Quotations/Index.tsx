import React, { useState } from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, FileSpreadsheet, Plus } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, InputField, Modal, SelectField } from '@/components/ui/Primitives';
import type { Paginated, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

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
    updated_at: string;
}

export default function QuotationsIndex({
    quotations,
    projects,
    latestRate,
}: {
    quotations: Paginated<QuotationSummary>;
    projects: Array<{ id: number; reference: string; name: string }>;
    latestRate: number;
}) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const [modalOpen, setModalOpen] = useState(false);

    const form = useForm({
        project_id: projects[0]?.id ? String(projects[0].id) : '',
        title: 'Devis Fourniture & Installation Solaire',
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

    return (
        <AppLayout
            title="Devis USD / CDF"
            subtitle="Chiffrage commercial multi-devises alimenté par la nomenclature (BOM) des études"
            actions={
                hasPermission(perms, 'quotations.manage') && (
                    <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
                        <Plus className="h-4 w-4" />
                        Nouveau devis
                    </Button>
                )
            }
        >
            <Head title="Devis USD / CDF" />

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                            <tr>
                                <th className="px-5 py-3">Référence</th>
                                <th className="px-5 py-3">Projet & Client</th>
                                <th className="px-5 py-3">Statut</th>
                                <th className="px-5 py-3 text-right">Total TTC (USD)</th>
                                <th className="px-5 py-3 text-right">Total TTC (CDF)</th>
                                <th className="px-5 py-3 text-right"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {quotations.data.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                                        <FileSpreadsheet className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                                        Aucun devis enregistré.
                                    </td>
                                </tr>
                            ) : (
                                quotations.data.map((q) => (
                                    <tr key={q.id} className="hover:bg-slate-50">
                                        <td className="px-5 py-3.5">
                                            <div className="font-mono text-xs font-semibold text-amber-700">{q.reference}</div>
                                            <div className="font-medium text-slate-900">{q.title}</div>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-slate-600">
                                            <div className="font-medium text-slate-800">{q.project?.reference} — {q.project?.name}</div>
                                            <div>{q.client?.name}</div>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <Badge tone={q.status === 'approved' ? 'emerald' : 'blue'}>{q.status}</Badge>
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                            ${q.total_ttc_usd.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                                            {Math.round(q.total_ttc_cdf).toLocaleString('fr-FR')} CDF
                                            <div className="text-[10px] text-slate-400">1 USD = {q.exchange_rate_usd_cdf}</div>
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            <Link href={routeUrl('quotations.show', q.id)}>
                                                <Button variant="secondary" size="sm">
                                                    Ouvrir <ArrowRight className="h-3.5 w-3.5" />
                                                </Button>
                                            </Link>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Créer un devis USD / CDF">
                <form onSubmit={submit} className="space-y-4">
                    <SelectField
                        label="Projet"
                        required
                        value={form.data.project_id}
                        onChange={(e) => form.setData('project_id', e.target.value)}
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
                        />
                        <InputField
                            label="Main-d'œuvre (USD)"
                            type="number"
                            step="10"
                            value={form.data.labor_cost_usd}
                            onChange={(e) => form.setData('labor_cost_usd', e.target.value)}
                        />
                        <InputField
                            label="Transport / Logistique (USD)"
                            type="number"
                            step="10"
                            value={form.data.transport_cost_usd}
                            onChange={(e) => form.setData('transport_cost_usd', e.target.value)}
                        />
                        <InputField
                            label="Marge (%)"
                            type="number"
                            step="0.5"
                            value={form.data.margin_pct}
                            onChange={(e) => form.setData('margin_pct', e.target.value)}
                        />
                        <InputField
                            label="TVA / Taxe (%)"
                            type="number"
                            step="0.5"
                            value={form.data.tax_pct}
                            onChange={(e) => form.setData('tax_pct', e.target.value)}
                        />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                            type="checkbox"
                            checked={form.data.auto_populate_bom}
                            onChange={(e) => form.setData('auto_populate_bom', e.target.checked)}
                            className="rounded border-slate-300 text-amber-600"
                        />
                        Pré-remplir automatiquement la nomenclature depuis les calculs PV / Batteries / Onduleurs du projet
                    </label>
                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Générer le devis
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
