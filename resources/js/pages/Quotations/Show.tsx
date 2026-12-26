import React, { useState } from "react";
import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import {
    AlertOctagon,
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Download,
    DraftingCompass,
    FileSpreadsheet,
    Info,
    Pencil,
    Plus,
    Receipt,
    Save,
    Send,
    ShieldCheck,
    Trash2,
} from "@/components/ui/icons";
import {
    FinancialSummary,
    type FinancialOutputs,
} from "@/components/domain/FinancialSummary";
import { SendQuotationModal } from "@/components/domain/SendQuotationModal";
import { ClientProposal } from "@/components/domain/ClientProposal";
import AppLayout from "@/layouts/AppLayout";
import { PdfActions } from '@/components/ui/PdfActions';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    EmptyState,
    InputField,
    KpiCard,
    Modal,
    SelectField,
    TextareaField,
} from "@/components/ui/Primitives";
import {
    QUOTATION_CATEGORY_LABELS,
    QUOTATION_STATUS_META,
    QUOTATION_SENT_VIA_LABELS,
    formatDate,
    formatMoney,
    formatNumber,
} from "@/lib/format";
import type { SharedPageProps } from "@/types";
import { hasPermission, routeUrl } from "@/lib/ziggy";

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
    display_currency: "USD" | "CDF";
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
    valid_until: string | null;
    sent_at: string | null;
    sent_via: string | null;
    client?: {
        id: number;
        name: string;
        contact_name: string | null;
        phone: string | null;
        email: string | null;
        country: string;
    };
    organization?: { id: number; name: string; phone: string | null; email: string | null };
    items: QuotationItemRow[];
}

interface ConsistencyCheck {
    severity: "error" | "warning" | "info" | "ok";
    code: string;
    message: string;
    building_code: string | null;
}

interface ConsistencyReport {
    status: "error" | "warning" | "ok";
    checks: ConsistencyCheck[];
    counts: Record<string, number>;
}

interface FinancialRunRow {
    id: number;
    status: string;
    version_number: number;
    outputs_json: FinancialOutputs;
    building?: { id: number; code: string; name: string };
}

interface InvoiceRef {
    id: number;
    reference: string;
    status: string;
    total_ttc_usd: number;
    amount_paid_usd: number;
    balance_usd: number;
}

const CHECK_META: Record<
    ConsistencyCheck["severity"],
    { icon: React.ComponentType<{ className?: string }>; cls: string }
> = {
    error: { icon: AlertOctagon, cls: "text-danger" },
    warning: { icon: AlertTriangle, cls: "text-warning" },
    info: { icon: Info, cls: "text-info" },
    ok: { icon: CheckCircle2, cls: "text-success" },
};

export default function QuotationShow({
    quotation,
    catalog,
    consistency,
    financialRuns = [],
    invoice = null,
    canSaveContact = false,
}: {
    quotation: QuotationDetail;
    catalog: Array<{
        id: number;
        category: string;
        manufacturer: string;
        model: string;
        unit_price_usd: number | null;
        unit_label: string;
    }>;
    consistency?: ConsistencyReport;
    financialRuns?: FinancialRunRow[];
    invoice?: InvoiceRef | null;
    canSaveContact?: boolean;
}) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const canManage = hasPermission(perms, "quotations.manage");

    const [editingItem, setEditingItem] = useState<QuotationItemRow | null>(
        null,
    );
    const [deletingItem, setDeletingItem] = useState<QuotationItemRow | null>(
        null,
    );
    const [deletingQuotation, setDeletingQuotation] = useState(false);
    const [invoicing, setInvoicing] = useState(false);
    const [sending, setSending] = useState(false);
    const [clientView, setClientView] = useState(false);
    const invoiceForm = useForm({
        deposit_requested_pct: "50",
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: new Date(Date.now() + 30 * 86400000)
            .toISOString()
            .slice(0, 10),
        payment_terms: "",
    });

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
        valid_until: quotation.valid_until?.slice(0, 10) ?? "",
        notes: quotation.notes ?? "",
        terms_text: quotation.terms_text ?? "",
    });

    const itemForm = useForm({
        equipment_item_id: "",
        category: "equipment",
        description: "",
        unit: "pièce",
        quantity: "1",
        unit_price_usd: "0",
    });

    const editItemForm = useForm({
        category: "equipment",
        description: "",
        unit: "pièce",
        quantity: "1",
        unit_price_usd: "0",
    });

    const openEditItem = (it: QuotationItemRow) => {
        setEditingItem(it);
        editItemForm.setData({
            category: it.category,
            description: it.description,
            unit: it.unit,
            quantity: String(it.quantity),
            unit_price_usd: String(it.unit_price_usd),
        });
        editItemForm.clearErrors();
    };

    const submitEditItem = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingItem) return;
        editItemForm.put(
            routeUrl("quotations.items.update", [quotation.id, editingItem.id]),
            {
                onSuccess: () => setEditingItem(null),
            },
        );
    };

    const pickCatalog = (id: string) => {
        const found = catalog.find((c) => String(c.id) === id);
        if (!found) {
            itemForm.setData("equipment_item_id", "");
            return;
        }
        itemForm.setData({
            ...itemForm.data,
            equipment_item_id: id,
            category: "equipment",
            description: `${found.manufacturer} ${found.model}`,
            unit: found.unit_label,
            unit_price_usd: String(found.unit_price_usd ?? 0),
        });
    };

    const st = QUOTATION_STATUS_META[quotation.status] ?? {
        label: quotation.status,
        tone: "neutral" as const,
    };

    return (
        <AppLayout
            title={`${quotation.reference} — ${quotation.title}`}
            subtitle={`Client : ${quotation.client?.name ?? "—"} · Projet : ${quotation.project?.reference ?? "—"}${
                quotation.sent_at
                    ? ` · Envoyé le ${formatDate(quotation.sent_at)}${QUOTATION_SENT_VIA_LABELS[quotation.sent_via ?? ""] ?? ""}`
                    : ""
            }`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {canManage && ["draft", "sent"].includes(quotation.status) && (
                        <Button size="sm" onClick={() => setSending(true)}>
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            {quotation.status === "sent" ? "Relancer le client" : "Envoyer au client"}
                        </Button>
                    )}
                    <Button
                        variant="secondary"
                        size="sm"
                        aria-pressed={clientView}
                        onClick={() => setClientView((v) => !v)}
                    >
                        {clientView ? "Vue ingénieur" : "Vue client"}
                    </Button>
                    {invoice ? (
                        <Link href={routeUrl("invoices.show", invoice.id)}>
                            <Button variant="secondary" size="sm">
                                <Receipt className="h-3.5 w-3.5" />
                                Facture {invoice.reference}
                            </Button>
                        </Link>
                    ) : (
                        canManage &&
                        quotation.status === "approved" && (
                            <Button
                                size="sm"
                                onClick={() => setInvoicing(true)}
                            >
                                <Receipt className="h-3.5 w-3.5" />
                                Convertir en facture
                            </Button>
                        )
                    )}
                    <PdfActions url={routeUrl("quotations.export.pdf", quotation.id)} label="PDF client" />
                    <a href={routeUrl("quotations.export.excel", quotation.id)}>
                        <Button variant="secondary" size="sm">
                            <Download className="h-3.5 w-3.5" />
                            Exporter Excel
                        </Button>
                    </a>
                    {canManage && (
                        <Button
                            variant="accent"
                            size="sm"
                            onClick={() =>
                                router.post(
                                    routeUrl(
                                        "quotations.sync-diagram-bom",
                                        quotation.id,
                                    ),
                                )
                            }
                        >
                            <DraftingCompass className="h-3.5 w-3.5" />
                            Importer BOM & métrés schémas
                        </Button>
                    )}
                    <Link href={routeUrl("quotations.index")}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Tous les devis
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={quotation.reference} />

            {clientView && (
                <ClientProposal
                    documentLabel="Proposition"
                    reference={quotation.reference}
                    clientName={quotation.client?.name}
                    projectName={quotation.project?.name}
                    lines={quotation.items}
                    totalHtUsd={quotation.total_ht_usd}
                    taxPct={quotation.tax_pct}
                    taxUsd={quotation.tax_amount_usd}
                    totalTtcUsd={quotation.total_ttc_usd}
                    totalTtcCdf={quotation.total_ttc_cdf}
                    rateUsdCdf={quotation.exchange_rate_usd_cdf}
                    paybackYears={
                        financialRuns.find(
                            (r) =>
                                r.outputs_json &&
                                (r.outputs_json.payback_years ?? null) !== null,
                        )?.outputs_json.payback_years ?? null
                    }
                    checks={consistency?.checks ?? []}
                />
            )}

            {!clientView && (
                <>
                    {/* Dual Currency KPI Banner */}
                    <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <KpiCard
                            label="Sous-total matériel"
                            value={formatNumber(
                                quotation.subtotal_equipment_usd,
                                2,
                                2,
                            )}
                            unit="USD"
                            tone="neutral"
                        />
                        <KpiCard
                            label="Total HT (M.O., transport, marge)"
                            value={formatNumber(quotation.total_ht_usd, 2, 2)}
                            unit="USD"
                            tone="primary"
                        />
                        <KpiCard
                            label="Total TTC (USD)"
                            value={formatNumber(quotation.total_ttc_usd, 2, 2)}
                            unit="USD"
                            sublabel={`TVA ${quotation.tax_pct} % : ${formatMoney(quotation.tax_amount_usd, "USD")}`}
                            tone="accent"
                        />
                        <KpiCard
                            label="Équivalent TTC (CDF)"
                            value={formatNumber(
                                Math.round(quotation.total_ttc_cdf),
                                0,
                            )}
                            unit="CDF"
                            sublabel={`Taux figé : 1 USD = ${formatNumber(quotation.exchange_rate_usd_cdf, 0)} CDF`}
                            tone="success"
                        />
                    </div>

                    {consistency && consistency.checks.length > 0 && (
                        <Card className="mb-6 p-5" accentTop>
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-text">
                                    <ShieldCheck
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                    />
                                    Cohérence avec l&apos;étude
                                </h2>
                                <Badge
                                    tone={
                                        consistency.status === "error"
                                            ? "danger"
                                            : consistency.status === "warning"
                                              ? "warning"
                                              : consistency.counts.ok > 0
                                                ? "success"
                                                : "neutral"
                                    }
                                >
                                    {consistency.status === "error"
                                        ? `${consistency.counts.error} écart(s) bloquant(s)`
                                        : consistency.status === "warning"
                                          ? `${consistency.counts.warning} point(s) à vérifier`
                                          : consistency.counts.ok > 0
                                            ? "Devis conforme au dimensionnement"
                                            : "Non vérifiable"}
                                </Badge>
                            </div>
                            <ul className="space-y-1.5">
                                {consistency.checks.map((c, i) => {
                                    const meta = CHECK_META[c.severity];
                                    const Icon = meta.icon;
                                    return (
                                        <li
                                            key={`${c.code}-${i}`}
                                            className="flex items-start gap-2 text-xs text-text"
                                        >
                                            <Icon
                                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${meta.cls}`}
                                                aria-hidden="true"
                                            />
                                            <span>
                                                {c.building_code && (
                                                    <strong className="font-mono">
                                                        [{c.building_code}]{" "}
                                                    </strong>
                                                )}
                                                {c.message}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </Card>
                    )}

                    {financialRuns
                        .filter(
                            (r) =>
                                r.outputs_json &&
                                Object.keys(r.outputs_json).length > 0,
                        )
                        .map((r) => (
                            <div key={r.id} className="mb-6">
                                <h2 className="mb-2 font-heading text-sm font-semibold text-text">
                                    Rentabilité pour le client
                                    {r.building ? ` — ${r.building.code}` : ""}{" "}
                                    (v{r.version_number})
                                </h2>
                                <FinancialSummary
                                    outputs={r.outputs_json}
                                    rateUsdCdf={quotation.exchange_rate_usd_cdf}
                                    compact
                                />
                            </div>
                        ))}

                    <div className="grid gap-6 lg:grid-cols-3">
                        {/* Line Items */}
                        <div className="min-w-0 space-y-5 lg:col-span-2">
                            <Card className="overflow-hidden" accentTop>
                                <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                                    <h2 className="font-heading text-sm font-semibold text-text">
                                        Postes & Nomenclature (
                                        {quotation.items.length})
                                    </h2>
                                    <span className="text-xs text-muted">
                                        Devise principale :{" "}
                                        <strong className="font-mono text-text">
                                            {quotation.display_currency}
                                        </strong>
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    {quotation.items.length === 0 ? (
                                        <div className="p-6">
                                            <EmptyState
                                                icon={FileSpreadsheet}
                                                title="Aucune ligne dans ce devis"
                                                description="Ajoutez des équipements depuis le catalogue ci-dessous ou importez automatiquement la nomenclature (BOM) des schémas."
                                            />
                                        </div>
                                    ) : (
                                        <table className="min-w-full divide-y divide-border text-xs">
                                            <thead className="bg-surface-raised text-left font-semibold text-muted uppercase">
                                                <tr>
                                                    <th className="px-4 py-2.5">
                                                        Désignation
                                                    </th>
                                                    <th className="px-4 py-2.5">
                                                        Catégorie
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Qté
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        P.U. (USD)
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Total (USD)
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right"></th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border bg-surface">
                                                {quotation.items.map((it) => (
                                                    <tr
                                                        key={it.id}
                                                        className="hover:bg-surface-raised/60"
                                                    >
                                                        <td className="px-4 py-2.5 font-medium text-text">
                                                            <div>
                                                                {it.description}
                                                            </div>
                                                            {it.unit_price_usd ===
                                                                0 && (
                                                                <span className="text-[11px] font-medium text-warning">
                                                                    Prix
                                                                    unitaire à
                                                                    renseigner
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5">
                                                            <Badge tone="neutral">
                                                                {QUOTATION_CATEGORY_LABELS[
                                                                    it.category
                                                                ] ??
                                                                    it.category}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                            {formatNumber(
                                                                it.quantity,
                                                                2,
                                                            )}{" "}
                                                            {it.unit}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                            {formatMoney(
                                                                it.unit_price_usd,
                                                                "USD",
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-text tabular-nums">
                                                            {formatMoney(
                                                                it.line_total_usd,
                                                                "USD",
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right">
                                                            {canManage && (
                                                                <div className="inline-flex items-center gap-1">
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() =>
                                                                            openEditItem(
                                                                                it,
                                                                            )
                                                                        }
                                                                        aria-label={`Modifier ${it.description}`}
                                                                        title="Modifier la ligne"
                                                                    >
                                                                        <Pencil className="h-3.5 w-3.5" />
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() =>
                                                                            setDeletingItem(
                                                                                it,
                                                                            )
                                                                        }
                                                                        aria-label={`Supprimer ${it.description}`}
                                                                        title="Supprimer la ligne"
                                                                        className="text-danger hover:text-danger"
                                                                    >
                                                                        <Trash2 className="h-3.5 w-3.5" />
                                                                    </Button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            </Card>

                            {/* Add Line Item */}
                            {canManage && (
                                <Card className="p-5">
                                    <h3 className="font-heading text-sm font-semibold text-text">
                                        Ajouter une ligne au devis
                                    </h3>
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            itemForm.post(
                                                routeUrl(
                                                    "quotations.items.store",
                                                    quotation.id,
                                                ),
                                                {
                                                    onSuccess: () =>
                                                        itemForm.reset(),
                                                },
                                            );
                                        }}
                                        className="mt-3 grid gap-3 sm:grid-cols-3"
                                    >
                                        <SelectField
                                            label="Depuis le catalogue (optionnel)"
                                            className="sm:col-span-2"
                                            value={
                                                itemForm.data.equipment_item_id
                                            }
                                            onChange={(e) =>
                                                pickCatalog(e.target.value)
                                            }
                                            error={
                                                itemForm.errors
                                                    .equipment_item_id
                                            }
                                        >
                                            <option value="">
                                                — Saisie libre —
                                            </option>
                                            {catalog.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    [{c.category}]{" "}
                                                    {c.manufacturer} {c.model} (
                                                    {formatMoney(
                                                        c.unit_price_usd ?? 0,
                                                        "USD",
                                                    )}
                                                    )
                                                </option>
                                            ))}
                                        </SelectField>
                                        <SelectField
                                            label="Catégorie"
                                            value={itemForm.data.category}
                                            onChange={(e) =>
                                                itemForm.setData(
                                                    "category",
                                                    e.target.value,
                                                )
                                            }
                                        >
                                            <option value="equipment">
                                                Équipement
                                            </option>
                                            <option value="labor">
                                                Main-d&apos;œuvre
                                            </option>
                                            <option value="transport">
                                                Transport
                                            </option>
                                            <option value="civil">
                                                Génie civil
                                            </option>
                                            <option value="service">
                                                Étude / Mise en service
                                            </option>
                                            <option value="other">Autre</option>
                                        </SelectField>
                                        <InputField
                                            label="Description"
                                            required
                                            className="sm:col-span-3"
                                            value={itemForm.data.description}
                                            onChange={(e) =>
                                                itemForm.setData(
                                                    "description",
                                                    e.target.value,
                                                )
                                            }
                                            error={itemForm.errors.description}
                                        />
                                        <InputField
                                            label="Quantité"
                                            type="number"
                                            step="0.1"
                                            required
                                            value={itemForm.data.quantity}
                                            onChange={(e) =>
                                                itemForm.setData(
                                                    "quantity",
                                                    e.target.value,
                                                )
                                            }
                                            error={itemForm.errors.quantity}
                                        />
                                        <InputField
                                            label="Unité"
                                            required
                                            value={itemForm.data.unit}
                                            onChange={(e) =>
                                                itemForm.setData(
                                                    "unit",
                                                    e.target.value,
                                                )
                                            }
                                            error={itemForm.errors.unit}
                                        />
                                        <InputField
                                            label="Prix unitaire (USD)"
                                            type="number"
                                            step="0.01"
                                            required
                                            value={itemForm.data.unit_price_usd}
                                            onChange={(e) =>
                                                itemForm.setData(
                                                    "unit_price_usd",
                                                    e.target.value,
                                                )
                                            }
                                            error={
                                                itemForm.errors.unit_price_usd
                                            }
                                        />
                                        <div className="sm:col-span-3">
                                            <Button
                                                type="submit"
                                                variant="secondary"
                                                loading={itemForm.processing}
                                            >
                                                <Plus className="h-4 w-4" />{" "}
                                                Ajouter la ligne
                                            </Button>
                                        </div>
                                    </form>
                                </Card>
                            )}
                        </div>

                        {/* Financial Parameters */}
                        <Card className="p-5">
                            <h3 className="font-heading text-sm font-semibold text-text">
                                Paramètres financiers & Devises
                            </h3>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    headerForm.put(
                                        routeUrl(
                                            "quotations.update",
                                            quotation.id,
                                        ),
                                    );
                                }}
                                className="mt-4 space-y-3"
                            >
                                <InputField
                                    label="Intitulé"
                                    required
                                    disabled={!canManage}
                                    value={headerForm.data.title}
                                    onChange={(e) =>
                                        headerForm.setData(
                                            "title",
                                            e.target.value,
                                        )
                                    }
                                    error={headerForm.errors.title}
                                />
                                <InputField
                                    label="Valable jusqu'au"
                                    type="date"
                                    required
                                    disabled={!canManage}
                                    value={headerForm.data.valid_until}
                                    onChange={(e) => headerForm.setData("valid_until", e.target.value)}
                                    error={headerForm.errors.valid_until}
                                />
                                <div className="grid grid-cols-2 gap-2">
                                    <SelectField
                                        label="Statut"
                                        disabled={!canManage}
                                        value={headerForm.data.status}
                                        onChange={(e) =>
                                            headerForm.setData(
                                                "status",
                                                e.target.value,
                                            )
                                        }
                                    >
                                        <option value="draft">Brouillon</option>
                                        <option value="sent">Envoyé</option>
                                        <option value="approved">Validé</option>
                                        <option value="rejected">Refusé</option>
                                        <option value="expired">Expiré</option>
                                    </SelectField>
                                    <SelectField
                                        label="Devise d'affichage"
                                        disabled={!canManage}
                                        value={headerForm.data.display_currency}
                                        onChange={(e) =>
                                            headerForm.setData(
                                                "display_currency",
                                                e.target.value as "USD" | "CDF",
                                            )
                                        }
                                    >
                                        <option value="USD">USD ($)</option>
                                        <option value="CDF">CDF</option>
                                    </SelectField>
                                </div>
                                <InputField
                                    label="Taux USD → CDF"
                                    type="number"
                                    step="1"
                                    disabled={!canManage}
                                    value={
                                        headerForm.data.exchange_rate_usd_cdf
                                    }
                                    onChange={(e) =>
                                        headerForm.setData(
                                            "exchange_rate_usd_cdf",
                                            e.target.value,
                                        )
                                    }
                                    error={
                                        headerForm.errors.exchange_rate_usd_cdf
                                    }
                                />
                                <InputField
                                    label="Main-d'œuvre globale (USD)"
                                    type="number"
                                    step="10"
                                    disabled={!canManage}
                                    value={headerForm.data.labor_cost_usd}
                                    onChange={(e) =>
                                        headerForm.setData(
                                            "labor_cost_usd",
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputField
                                    label="Transport / logistique (USD)"
                                    type="number"
                                    step="10"
                                    disabled={!canManage}
                                    value={headerForm.data.transport_cost_usd}
                                    onChange={(e) =>
                                        headerForm.setData(
                                            "transport_cost_usd",
                                            e.target.value,
                                        )
                                    }
                                />
                                <div className="grid grid-cols-3 gap-2">
                                    <InputField
                                        label="Marge (%)"
                                        type="number"
                                        step="0.5"
                                        disabled={!canManage}
                                        value={headerForm.data.margin_pct}
                                        onChange={(e) =>
                                            headerForm.setData(
                                                "margin_pct",
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputField
                                        label="Remise (%)"
                                        type="number"
                                        step="0.5"
                                        disabled={!canManage}
                                        value={headerForm.data.discount_pct}
                                        onChange={(e) =>
                                            headerForm.setData(
                                                "discount_pct",
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputField
                                        label="TVA (%)"
                                        type="number"
                                        step="0.5"
                                        disabled={!canManage}
                                        value={headerForm.data.tax_pct}
                                        onChange={(e) =>
                                            headerForm.setData(
                                                "tax_pct",
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                                <TextareaField
                                    label="Notes commerciales"
                                    rows={2}
                                    disabled={!canManage}
                                    value={headerForm.data.notes}
                                    onChange={(e) =>
                                        headerForm.setData(
                                            "notes",
                                            e.target.value,
                                        )
                                    }
                                />
                                <TextareaField
                                    label="Conditions / Validité"
                                    rows={2}
                                    disabled={!canManage}
                                    value={headerForm.data.terms_text}
                                    onChange={(e) =>
                                        headerForm.setData(
                                            "terms_text",
                                            e.target.value,
                                        )
                                    }
                                />
                                {canManage && (
                                    <div className="space-y-2 pt-1">
                                        <Button
                                            type="submit"
                                            variant="accent"
                                            loading={headerForm.processing}
                                            className="w-full"
                                        >
                                            <Save className="h-4 w-4" />{" "}
                                            Recalculer & Enregistrer
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() =>
                                                setDeletingQuotation(true)
                                            }
                                            className="w-full text-danger hover:text-danger"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />{" "}
                                            Supprimer ce devis
                                        </Button>
                                    </div>
                                )}
                            </form>
                        </Card>
                    </div>
                </>
            )}

            {/* Edit Line Item Modal */}
            <Modal
                open={Boolean(editingItem)}
                onClose={() => setEditingItem(null)}
                title="Modifier une ligne du devis"
                maxWidth="max-w-lg"
            >
                <form onSubmit={submitEditItem} className="space-y-4">
                    <InputField
                        label="Description"
                        required
                        value={editItemForm.data.description}
                        onChange={(e) =>
                            editItemForm.setData("description", e.target.value)
                        }
                        error={editItemForm.errors.description}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <SelectField
                            label="Catégorie"
                            value={editItemForm.data.category}
                            onChange={(e) =>
                                editItemForm.setData("category", e.target.value)
                            }
                        >
                            <option value="equipment">Équipement</option>
                            <option value="labor">Main-d&apos;œuvre</option>
                            <option value="transport">Transport</option>
                            <option value="civil">Génie civil</option>
                            <option value="service">
                                Étude / Mise en service
                            </option>
                            <option value="other">Autre</option>
                        </SelectField>
                        <InputField
                            label="Unité"
                            required
                            value={editItemForm.data.unit}
                            onChange={(e) =>
                                editItemForm.setData("unit", e.target.value)
                            }
                            error={editItemForm.errors.unit}
                        />
                        <InputField
                            label="Quantité"
                            type="number"
                            step="0.01"
                            required
                            value={editItemForm.data.quantity}
                            onChange={(e) =>
                                editItemForm.setData("quantity", e.target.value)
                            }
                            error={editItemForm.errors.quantity}
                        />
                        <InputField
                            label="Prix unitaire (USD)"
                            type="number"
                            step="0.01"
                            required
                            value={editItemForm.data.unit_price_usd}
                            onChange={(e) =>
                                editItemForm.setData(
                                    "unit_price_usd",
                                    e.target.value,
                                )
                            }
                            error={editItemForm.errors.unit_price_usd}
                        />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setEditingItem(null)}
                        >
                            Annuler
                        </Button>
                        <Button type="submit" loading={editItemForm.processing}>
                            Enregistrer la ligne
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deletingItem)}
                onClose={() => setDeletingItem(null)}
                onConfirm={() => {
                    if (!deletingItem) return;
                    router.delete(
                        routeUrl("quotations.items.destroy", [
                            quotation.id,
                            deletingItem.id,
                        ]),
                        {
                            onFinish: () => setDeletingItem(null),
                        },
                    );
                }}
                title="Retirer cette ligne ?"
                message={
                    deletingItem
                        ? `La ligne « ${deletingItem.description} » sera supprimée et les totaux recalculés.`
                        : ""
                }
                confirmLabel="Retirer"
                tone="danger"
            />

            <ConfirmDialog
                open={deletingQuotation}
                onClose={() => setDeletingQuotation(false)}
                onConfirm={() =>
                    router.delete(
                        routeUrl("quotations.destroy", quotation.id),
                        {
                            onFinish: () => setDeletingQuotation(false),
                        },
                    )
                }
                title="Supprimer ce devis ?"
                message={`Le devis ${quotation.reference} sera archivé / supprimé.`}
                confirmLabel="Supprimer"
                tone="danger"
            />
            <Modal
                open={invoicing}
                onClose={() => setInvoicing(false)}
                title="Convertir le devis en facture"
                subtitle={`${quotation.reference} · ${formatMoney(quotation.total_ttc_usd, "USD")} TTC`}
                maxWidth="max-w-lg"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        invoiceForm.post(
                            routeUrl("quotations.invoice.store", quotation.id),
                            { onSuccess: () => setInvoicing(false) },
                        );
                    }}
                    className="space-y-3"
                >
                    <InputField
                        label="Acompte demandé à la commande"
                        unit="%"
                        type="number"
                        min={0}
                        max={100}
                        step="1"
                        value={invoiceForm.data.deposit_requested_pct}
                        onChange={(e) =>
                            invoiceForm.setData(
                                "deposit_requested_pct",
                                e.target.value,
                            )
                        }
                        error={invoiceForm.errors.deposit_requested_pct}
                        hint={`Soit ${formatMoney((quotation.total_ttc_usd * Number(invoiceForm.data.deposit_requested_pct || 0)) / 100, "USD")}`}
                    />
                    <div className="grid grid-cols-2 gap-3">
                        <InputField
                            label="Date d'émission"
                            type="date"
                            value={invoiceForm.data.issue_date}
                            onChange={(e) =>
                                invoiceForm.setData(
                                    "issue_date",
                                    e.target.value,
                                )
                            }
                            error={invoiceForm.errors.issue_date}
                        />
                        <InputField
                            label="Échéance"
                            type="date"
                            value={invoiceForm.data.due_date}
                            onChange={(e) =>
                                invoiceForm.setData("due_date", e.target.value)
                            }
                            error={invoiceForm.errors.due_date}
                        />
                    </div>
                    <TextareaField
                        label="Conditions de règlement (optionnel)"
                        rows={3}
                        value={invoiceForm.data.payment_terms}
                        onChange={(e) =>
                            invoiceForm.setData("payment_terms", e.target.value)
                        }
                        error={invoiceForm.errors.payment_terms}
                        hint="Laissé vide : conditions standard USD/CDF, espèces, Mobile Money, virement."
                    />
                    {(invoiceForm.errors as Record<string, string>)
                        .quotation && (
                        <p className="text-xs text-danger">
                            {
                                (invoiceForm.errors as Record<string, string>)
                                    .quotation
                            }
                        </p>
                    )}
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setInvoicing(false)}
                        >
                            Annuler
                        </Button>
                        <Button type="submit" loading={invoiceForm.processing}>
                            Émettre la facture
                        </Button>
                    </div>
                </form>
            </Modal>
            {sending && (
                <SendQuotationModal
                    quotation={quotation}
                    blockingIssues={consistency?.counts.error ?? 0}
                    canSaveContact={canSaveContact}
                    onClose={() => setSending(false)}
                    onSent={() => {
                        // Sinon « Enregistrer » renverrait l'ancien statut du formulaire.
                        headerForm.setData("status", "sent");
                        setSending(false);
                    }}
                />
            )}
        </AppLayout>
    );
}
