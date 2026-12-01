import React from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, DraftingCompass, Plus, Save, Trash2 } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, InputField, SelectField } from '@/components/ui/Primitives';
import { routeUrl } from '@/lib/ziggy';

interface QuotationItemRow {
    id: number;
    category: string;
    description: string;
    unit: string;
    quantity: number;
    unit_price_usd: number;
    line_total_usd: number;
}

interface QuotationDetail {
    id: number;
    reference: string;
    title: string;
    status: string;
    display_currency: 'USD' | 'CDF';
    exchange_rate_usd_cdf: number;
    labor_cost_usd: number;
    transport_cost_usd: number;
    margin_pct: number;
    discount_pct: number;
    tax_pct: number;
    subtotal_equipment_usd: number;
    total_ht_usd: number;
    tax_amount_usd: number;
    total_ttc_usd: number;
    total_ttc_cdf: number;
    notes: string | null;
    terms_text: string | null;
    project?: { id: number; reference: string; name: string };
    client?: { id: number; name: string };
    items: QuotationItemRow[];
}

export default function QuotationShow({
    quotation,
    catalog,
}: {
    quotation: QuotationDetail;
    catalog: Array<{ id: number; category: string; manufacturer: string; model: string; unit_price_usd: number | null; unit_label: string }>;
}) {
    const headerForm = useForm({
        title: quotation.title,
        status: quotation.status,
        display_currency: quotation.display_currency,
        exchange_rate_usd_cdf: String(quotation.exchange_rate_usd_cdf),
        labor_cost_usd: String(quotation.labor_cost_usd),
        transport_cost_usd: String(quotation.transport_cost_usd),
        margin_pct: String(quotation.margin_pct),
        discount_pct: String(quotation.discount_pct),
        tax_pct: String(quotation.tax_pct),
        notes: quotation.notes ?? '',
        terms_text: quotation.terms_text ?? '',
    });

    const itemForm = useForm({
        equipment_item_id: '',
        category: 'equipment',
        description: '',
        unit: 'pièce',
        quantity: '1',
        unit_price_usd: '0',
    });

    const pickCatalog = (id: string) => {
        const found = catalog.find((c) => String(c.id) === id);
        if (!found) {
            itemForm.setData('equipment_item_id', '');
            return;
        }
        itemForm.setData({
            ...itemForm.data,
            equipment_item_id: id,
            category: 'equipment',
            description: `${found.manufacturer} ${found.model}`,
            unit: found.unit_label,
            unit_price_usd: String(found.unit_price_usd ?? 0),
        });
    };

    return (
        <AppLayout
            title={`${quotation.reference} — ${quotation.title}`}
            subtitle={`Client : ${quotation.client?.name ?? '—'} · Projet : ${quotation.project?.reference ?? ''}`}
            actions={
                <div className="flex items-center gap-2">
                    <Button
                        variant="accent"
                        size="sm"
                        onClick={() => router.post(routeUrl('quotations.sync-diagram-bom', quotation.id))}
                    >
                        <DraftingCompass className="h-3.5 w-3.5" />
                        Importer BOM & métrés schémas
                    </Button>
                    <Link href={routeUrl('quotations.index')}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Tous les devis
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={quotation.reference} />

            {/* Dual Currency KPI Banner */}
            <div className="mb-6 grid gap-4 sm:grid-cols-4">
                <Card className="p-4">
                    <div className="text-xs text-slate-500">Sous-total matériel</div>
                    <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        ${quotation.subtotal_equipment_usd.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-xs text-slate-500">Total HT (avec M.O., transport, marge)</div>
                    <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        ${quotation.total_ht_usd.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-xs text-slate-500">Total TTC (USD)</div>
                    <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
                        ${quotation.total_ttc_usd.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[11px] text-slate-400">TVA {quotation.tax_pct}% : ${quotation.tax_amount_usd.toFixed(2)}</div>
                </Card>
                <Card className="p-4">
                    <div className="text-xs text-slate-500">Équivalent TTC (CDF)</div>
                    <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                        {Math.round(quotation.total_ttc_cdf).toLocaleString('fr-FR')} CDF
                    </div>
                    <div className="text-[11px] text-slate-400">Taux : 1 USD = {quotation.exchange_rate_usd_cdf} CDF</div>
                </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                {/* Line Items */}
                <div className="space-y-5 lg:col-span-2">
                    <Card className="overflow-hidden">
                        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
                            Postes & Nomenclature ({quotation.items.length})
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-slate-200 text-xs">
                                <thead className="bg-slate-50 text-left font-semibold text-slate-600 uppercase">
                                    <tr>
                                        <th className="px-4 py-2.5">Désignation</th>
                                        <th className="px-4 py-2.5">Catégorie</th>
                                        <th className="px-4 py-2.5 text-right">Qté</th>
                                        <th className="px-4 py-2.5 text-right">P.U. (USD)</th>
                                        <th className="px-4 py-2.5 text-right">Total (USD)</th>
                                        <th className="px-4 py-2.5"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                    {quotation.items.map((it) => (
                                        <tr key={it.id}>
                                            <td className="px-4 py-2.5 font-medium text-slate-900">{it.description}</td>
                                            <td className="px-4 py-2.5">
                                                <Badge tone="slate">{it.category}</Badge>
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {it.quantity} {it.unit}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                ${it.unit_price_usd.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                                ${it.line_total_usd.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => router.delete(routeUrl('quotations.items.destroy', [quotation.id, it.id]))}
                                                    className="text-rose-500 hover:text-rose-700"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* Add Line Item */}
                    <Card className="p-5">
                        <h3 className="text-sm font-semibold text-slate-900">Ajouter une ligne au devis</h3>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                itemForm.post(routeUrl('quotations.items.store', quotation.id), {
                                    onSuccess: () => itemForm.reset(),
                                });
                            }}
                            className="mt-3 grid gap-3 sm:grid-cols-3"
                        >
                            <SelectField
                                label="Depuis le catalogue (optionnel)"
                                className="sm:col-span-2"
                                value={itemForm.data.equipment_item_id}
                                onChange={(e) => pickCatalog(e.target.value)}
                            >
                                <option value="">— Saisie libre —</option>
                                {catalog.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        [{c.category}] {c.manufacturer} {c.model} (${c.unit_price_usd ?? 0})
                                    </option>
                                ))}
                            </SelectField>
                            <SelectField
                                label="Catégorie"
                                value={itemForm.data.category}
                                onChange={(e) => itemForm.setData('category', e.target.value)}
                            >
                                <option value="equipment">Matériel</option>
                                <option value="labor">Main-d&apos;œuvre</option>
                                <option value="transport">Transport</option>
                                <option value="civil">Génie civil</option>
                                <option value="service">Étude / Mise en service</option>
                                <option value="other">Autre</option>
                            </SelectField>
                            <InputField
                                label="Description"
                                required
                                className="sm:col-span-3"
                                value={itemForm.data.description}
                                onChange={(e) => itemForm.setData('description', e.target.value)}
                            />
                            <InputField
                                label="Quantité"
                                type="number"
                                step="0.1"
                                required
                                value={itemForm.data.quantity}
                                onChange={(e) => itemForm.setData('quantity', e.target.value)}
                            />
                            <InputField
                                label="Unité"
                                required
                                value={itemForm.data.unit}
                                onChange={(e) => itemForm.setData('unit', e.target.value)}
                            />
                            <InputField
                                label="Prix unitaire (USD)"
                                type="number"
                                step="0.01"
                                required
                                value={itemForm.data.unit_price_usd}
                                onChange={(e) => itemForm.setData('unit_price_usd', e.target.value)}
                            />
                            <div className="sm:col-span-3">
                                <Button type="submit" variant="secondary" disabled={itemForm.processing}>
                                    <Plus className="h-4 w-4" /> Ajouter la ligne
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>

                {/* Financial Parameters */}
                <Card className="p-5">
                    <h3 className="text-sm font-semibold text-slate-900">Paramètres financiers & Devises</h3>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            headerForm.put(routeUrl('quotations.update', quotation.id));
                        }}
                        className="mt-4 space-y-3"
                    >
                        <SelectField
                            label="Statut"
                            value={headerForm.data.status}
                            onChange={(e) => headerForm.setData('status', e.target.value)}
                        >
                            <option value="draft">Brouillon</option>
                            <option value="sent">Envoyé</option>
                            <option value="approved">Approuvé</option>
                            <option value="rejected">Refusé</option>
                            <option value="expired">Expiré</option>
                        </SelectField>
                        <InputField
                            label="Taux USD → CDF"
                            type="number"
                            step="1"
                            value={headerForm.data.exchange_rate_usd_cdf}
                            onChange={(e) => headerForm.setData('exchange_rate_usd_cdf', e.target.value)}
                        />
                        <InputField
                            label="Main-d'œuvre globale (USD)"
                            type="number"
                            step="10"
                            value={headerForm.data.labor_cost_usd}
                            onChange={(e) => headerForm.setData('labor_cost_usd', e.target.value)}
                        />
                        <InputField
                            label="Transport / logistique (USD)"
                            type="number"
                            step="10"
                            value={headerForm.data.transport_cost_usd}
                            onChange={(e) => headerForm.setData('transport_cost_usd', e.target.value)}
                        />
                        <div className="grid grid-cols-3 gap-2">
                            <InputField
                                label="Marge (%)"
                                type="number"
                                step="0.5"
                                value={headerForm.data.margin_pct}
                                onChange={(e) => headerForm.setData('margin_pct', e.target.value)}
                            />
                            <InputField
                                label="Remise (%)"
                                type="number"
                                step="0.5"
                                value={headerForm.data.discount_pct}
                                onChange={(e) => headerForm.setData('discount_pct', e.target.value)}
                            />
                            <InputField
                                label="TVA (%)"
                                type="number"
                                step="0.5"
                                value={headerForm.data.tax_pct}
                                onChange={(e) => headerForm.setData('tax_pct', e.target.value)}
                            />
                        </div>
                        <Button type="submit" variant="accent" disabled={headerForm.processing} className="w-full">
                            <Save className="h-4 w-4" /> Recalculer & Enregistrer
                        </Button>
                    </form>
                </Card>
            </div>
        </AppLayout>
    );
}
