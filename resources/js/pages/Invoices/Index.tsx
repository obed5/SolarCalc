import { Head, Link, router } from '@inertiajs/react';
import { ArrowRight, Receipt } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Card, EmptyState, KpiCard, Pagination, SelectField } from '@/components/ui/Primitives';
import { INVOICE_STATUS_META, formatMoney } from '@/lib/format';
import type { Paginated } from '@/types';
import { routeUrl, salesListUrl } from '@/lib/ziggy';
import { DemoFilterNote } from '@/components/domain/DemoFilterNote';

interface InvoiceSummary {
    id: number;
    reference: string;
    status: string;
    issue_date: string;
    due_date: string | null;
    total_ttc_usd: number;
    amount_paid_usd: number;
    balance_usd: number;
    client?: { id: number; name: string };
    project?: { id: number; reference: string; name: string };
    quotation?: { id: number; reference: string };
}

const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

const listUrl = (status: string, withoutDemo: boolean) => salesListUrl('invoices.index', { status, withoutDemo });

export default function InvoicesIndex({
    invoices,
    filters,
    totals,
}: {
    invoices: Paginated<InvoiceSummary>;
    filters: { status: string; without_demo: boolean };
    totals: { invoiced_usd: number; collected_usd: number; outstanding_usd: number; overdue_count: number };
}) {
    const today = new Date().toISOString().slice(0, 10);

    return (
        <AppLayout title="Factures & encaissements" subtitle="Suivi des acomptes, paiements Mobile Money / espèces / virement et soldes clients">
            <Head title="Factures" />

            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard label="Facturé" value={formatMoney(totals.invoiced_usd, 'USD')} tone="primary" />
                <KpiCard label="Encaissé" value={formatMoney(totals.collected_usd, 'USD')} tone="success" />
                <KpiCard label="Reste à encaisser" value={formatMoney(totals.outstanding_usd, 'USD')} tone="warning" />
                <KpiCard label="Factures échues" value={String(totals.overdue_count)} tone={totals.overdue_count > 0 ? 'danger' : 'neutral'} sublabel="solde > 0 et échéance dépassée" />
            </div>

            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <DemoFilterNote active={filters.without_demo} href={listUrl(filters.status, false)} />
                <div className="ml-auto w-56">
                    <SelectField
                        label="Statut"
                        value={filters.status}
                        onChange={(e) => router.get(listUrl(e.target.value, filters.without_demo), {}, { preserveState: true })}
                    >
                        <option value="">Tous</option>
                        <option value="unpaid">Reste à encaisser</option>
                        {Object.entries(INVOICE_STATUS_META).map(([k, v]) => (
                            <option key={k} value={k}>
                                {v.label}
                            </option>
                        ))}
                    </SelectField>
                </div>
            </div>

            <Card className="overflow-hidden" accentTop>
                {invoices.data.length === 0 ? (
                    <div className="p-6">
                        <EmptyState
                            icon={Receipt}
                            title={filters.status ? 'Aucune facture dans cet état' : 'Aucune facture'}
                            description="Une facture se crée depuis un devis accepté par le client (bouton « Convertir en facture » sur le devis)."
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-border text-sm">
                            <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                                <tr>
                                    <th className="px-5 py-3">Facture</th>
                                    <th className="px-5 py-3">Client & projet</th>
                                    <th className="px-5 py-3">Statut</th>
                                    <th className="px-5 py-3">Échéance</th>
                                    <th className="px-5 py-3 text-right">Total TTC</th>
                                    <th className="px-5 py-3 text-right">Encaissé</th>
                                    <th className="px-5 py-3 text-right">Solde</th>
                                    <th className="px-5 py-3" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {invoices.data.map((inv) => {
                                    const st = INVOICE_STATUS_META[inv.status] ?? { label: inv.status, tone: 'neutral' as const };
                                    const overdue = inv.balance_usd > 0 && inv.status !== 'cancelled' && inv.due_date !== null && inv.due_date.slice(0, 10) < today;
                                    return (
                                        <tr key={inv.id} className="hover:bg-surface-raised/60">
                                            <td className="px-5 py-3.5">
                                                <div className="font-mono text-xs font-semibold text-primary">{inv.reference}</div>
                                                <div className="text-xs text-muted">
                                                    {fmtDate(inv.issue_date)} · devis {inv.quotation?.reference}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-muted">
                                                <div className="font-medium text-text">{inv.client?.name ?? '—'}</div>
                                                <div>
                                                    {inv.project?.reference} — {inv.project?.name}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <Badge tone={st.tone}>{st.label}</Badge>
                                            </td>
                                            <td className={`px-5 py-3.5 text-xs ${overdue ? 'font-semibold text-danger' : 'text-muted'}`}>
                                                {fmtDate(inv.due_date)}
                                                {overdue && ' · échue'}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-mono tabular-nums">{formatMoney(inv.total_ttc_usd, 'USD')}</td>
                                            <td className="px-5 py-3.5 text-right font-mono text-success tabular-nums">{formatMoney(inv.amount_paid_usd, 'USD')}</td>
                                            <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums">{formatMoney(inv.balance_usd, 'USD')}</td>
                                            <td className="px-5 py-3.5 text-right">
                                                <Link href={routeUrl('invoices.show', inv.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                                                    Ouvrir <ArrowRight className="h-3.5 w-3.5" />
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
            <div className="mt-4">
                <Pagination paginated={invoices} />
            </div>
        </AppLayout>
    );
}
