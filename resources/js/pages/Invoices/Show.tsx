import React, { useState } from "react";
import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import { ArrowLeft, Ban, Download, Plus, Trash2 } from "@/components/ui/icons";
import AppLayout from "@/layouts/AppLayout";
import { ClientProposal } from "@/components/domain/ClientProposal";
import {
    Badge,
    Button,
    Card,
    CheckboxField,
    ConfirmDialog,
    InputField,
    KpiCard,
    Modal,
    SelectField,
    TextareaField,
} from "@/components/ui/Primitives";
import {
    INVOICE_STATUS_META,
    PAYMENT_METHOD_LABELS,
    formatMoney,
    formatNumber,
} from "@/lib/format";
import type { SharedPageProps } from "@/types";
import { hasPermission, routeUrl } from "@/lib/ziggy";

interface InvoiceLine {
    id: number;
    description: string;
    unit: string;
    quantity: number;
    unit_price_usd: number;
    line_total_usd: number;
}

interface Payment {
    id: number;
    paid_at: string;
    currency: "USD" | "CDF";
    amount: number;
    amount_usd: number;
    method: string;
    provider: string | null;
    transaction_reference: string | null;
    is_deposit: boolean;
    notes: string | null;
    recorder?: { id: number; name: string } | null;
}

interface InvoiceDetail {
    id: number;
    reference: string;
    status: string;
    issue_date: string;
    due_date: string | null;
    exchange_rate_usd_cdf: number;
    deposit_requested_pct: number;
    total_ht_usd: number;
    tax_pct: number;
    tax_amount_usd: number;
    total_ttc_usd: number;
    total_ttc_cdf: number;
    amount_paid_usd: number;
    balance_usd: number;
    payment_terms: string | null;
    cancellation_reason: string | null;
    client?: { id: number; name: string } | null;
    project?: { id: number; reference: string; name: string } | null;
    quotation?: { id: number; reference: string; title: string } | null;
    items: InvoiceLine[];
    payments: Payment[];
}

const MOBILE_MONEY_PROVIDERS = [
    "M-Pesa",
    "Airtel Money",
    "Orange Money",
    "Afrimoney",
];
const fmtDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString("fr-FR") : "—";

export default function InvoiceShow({
    invoice,
    depositRequestedUsd,
}: {
    invoice: InvoiceDetail;
    depositRequestedUsd: number;
}) {
    const { auth } = usePage<SharedPageProps>().props;
    const canManage = hasPermission(
        auth.user?.permissions,
        "quotations.manage",
    );
    const st = INVOICE_STATUS_META[invoice.status] ?? {
        label: invoice.status,
        tone: "neutral" as const,
    };
    const open = invoice.status !== "cancelled" && invoice.balance_usd > 0;
    const rate = invoice.exchange_rate_usd_cdf;

    const [paying, setPaying] = useState(false);
    const [clientView, setClientView] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [deleting, setDeleting] = useState<Payment | null>(null);

    const suggested =
        invoice.payments.length === 0 && depositRequestedUsd > 0
            ? depositRequestedUsd
            : invoice.balance_usd;
    const payForm = useForm({
        paid_at: new Date().toISOString().slice(0, 10),
        currency: "USD" as "USD" | "CDF",
        amount: suggested.toFixed(2),
        method: "mobile_money",
        provider: "M-Pesa",
        transaction_reference: "",
        notes: "",
    });
    const cancelForm = useForm({ reason: "" });

    const amountNum = Number(payForm.data.amount || 0);
    const amountUsd =
        payForm.data.currency === "CDF" ? amountNum / rate : amountNum;
    const paidPct =
        invoice.total_ttc_usd > 0
            ? Math.min(
                  100,
                  (invoice.amount_paid_usd / invoice.total_ttc_usd) * 100,
              )
            : 0;

    const setCurrency = (c: "USD" | "CDF") => {
        const usd =
            payForm.data.currency === "CDF" ? amountNum / rate : amountNum;
        payForm.setData((d) => ({
            ...d,
            currency: c,
            amount:
                c === "CDF"
                    ? Math.round(usd * rate).toString()
                    : usd.toFixed(2),
        }));
    };

    return (
        <AppLayout
            title={`Facture ${invoice.reference}`}
            subtitle={`${invoice.client?.name ?? "—"} · ${invoice.project?.reference ?? ""} ${invoice.project?.name ?? ""}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <Button
                        variant="secondary"
                        size="sm"
                        aria-pressed={clientView}
                        onClick={() => setClientView((v) => !v)}
                    >
                        {clientView ? "Vue gestion" : "Vue client"}
                    </Button>
                    <a
                        href={routeUrl("invoices.export.pdf", invoice.id)}
                        target="_blank"
                        rel="noopener"
                    >
                        <Button variant="secondary" size="sm">
                            <Download className="h-3.5 w-3.5" />
                            PDF
                        </Button>
                    </a>
                    {canManage && open && (
                        <Button
                            variant="accent"
                            size="sm"
                            onClick={() => setPaying(true)}
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Enregistrer un paiement
                        </Button>
                    )}
                    {canManage &&
                        invoice.status !== "cancelled" &&
                        invoice.payments.length === 0 && (
                            <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setCancelling(true)}
                            >
                                <Ban className="h-3.5 w-3.5" />
                                Annuler
                            </Button>
                        )}
                </div>
            }
        >
            <Head title={`Facture ${invoice.reference}`} />

            {clientView && (
                <ClientProposal
                    documentLabel="Facture"
                    reference={invoice.reference}
                    clientName={invoice.client?.name}
                    projectName={invoice.project?.name}
                    lines={invoice.items}
                    totalHtUsd={invoice.total_ht_usd}
                    taxPct={invoice.tax_pct}
                    taxUsd={invoice.tax_amount_usd}
                    totalTtcUsd={invoice.total_ttc_usd}
                    totalTtcCdf={invoice.total_ttc_cdf}
                    rateUsdCdf={rate}
                    aside={
                        <dl className="mt-6 space-y-1 border-t-[1.5px] border-rule pt-3 text-sm">
                            <div className="flex justify-between gap-2">
                                <dt className="text-muted">Émise le</dt>
                                <dd>{fmtDate(invoice.issue_date)}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-muted">Échéance</dt>
                                <dd>{fmtDate(invoice.due_date)}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-muted">Déjà réglé</dt>
                                <dd className="tabular-nums">
                                    {formatMoney(
                                        invoice.amount_paid_usd,
                                        "USD",
                                    )}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2 font-bold">
                                <dt>Reste à payer</dt>
                                <dd className="tabular-nums">
                                    {formatMoney(invoice.balance_usd, "USD")}
                                </dd>
                            </div>
                        </dl>
                    }
                />
            )}

            {!clientView && (
                <>
                    <div className="mb-4">
                        {invoice.quotation && (
                            <Link
                                href={routeUrl(
                                    "quotations.show",
                                    invoice.quotation.id,
                                )}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" /> Devis{" "}
                                {invoice.quotation.reference}
                            </Link>
                        )}
                    </div>

                    {invoice.status === "cancelled" && (
                        <Card className="mb-4 border-danger/40 p-4 text-sm text-danger">
                            Facture annulée : {invoice.cancellation_reason}
                        </Card>
                    )}

                    <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <KpiCard
                            label="Total TTC"
                            value={formatMoney(invoice.total_ttc_usd, "USD")}
                            sublabel={formatMoney(invoice.total_ttc_cdf, "CDF")}
                            tone="primary"
                        />
                        <KpiCard
                            label="Acompte demandé"
                            value={
                                depositRequestedUsd > 0
                                    ? formatMoney(depositRequestedUsd, "USD")
                                    : "—"
                            }
                            sublabel={
                                depositRequestedUsd > 0
                                    ? `${formatNumber(invoice.deposit_requested_pct, 0)} % du TTC`
                                    : "pas d’acompte"
                            }
                            tone="accent"
                        />
                        <KpiCard
                            label="Encaissé"
                            value={formatMoney(invoice.amount_paid_usd, "USD")}
                            sublabel={`${formatNumber(paidPct, 0)} % réglé`}
                            tone="success"
                        />
                        <KpiCard
                            label="Reste à payer"
                            value={formatMoney(invoice.balance_usd, "USD")}
                            sublabel={formatMoney(
                                invoice.balance_usd * rate,
                                "CDF",
                            )}
                            tone={
                                invoice.balance_usd > 0 ? "warning" : "success"
                            }
                        />
                    </div>

                    <div
                        className="mb-6 h-2 overflow-hidden rounded-full bg-surface-raised"
                        role="progressbar"
                        aria-valuenow={Math.round(paidPct)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Part réglée"
                    >
                        <div
                            className="h-full bg-success transition-all"
                            style={{ width: `${paidPct}%` }}
                        />
                    </div>

                    <div className="grid gap-6 lg:grid-cols-5">
                        <Card
                            className="overflow-hidden lg:col-span-3"
                            accentTop
                        >
                            <div className="flex items-center justify-between px-5 py-3">
                                <h2 className="font-heading text-sm font-semibold text-text">
                                    Lignes facturées
                                </h2>
                                <span className="text-xs text-muted">
                                    Émise le {fmtDate(invoice.issue_date)} ·
                                    échéance {fmtDate(invoice.due_date)}
                                </span>
                            </div>
                            <table className="min-w-full divide-y divide-border text-sm">
                                <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                                    <tr>
                                        <th className="px-5 py-2">
                                            Désignation
                                        </th>
                                        <th className="px-5 py-2 text-right">
                                            Qté
                                        </th>
                                        <th className="px-5 py-2 text-right">
                                            P.U.
                                        </th>
                                        <th className="px-5 py-2 text-right">
                                            Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {invoice.items.map((l) => (
                                        <tr key={l.id}>
                                            <td className="px-5 py-2.5 text-text">
                                                {l.description}
                                            </td>
                                            <td className="px-5 py-2.5 text-right font-mono tabular-nums">
                                                {formatNumber(l.quantity, 0)}{" "}
                                                {l.unit}
                                            </td>
                                            <td className="px-5 py-2.5 text-right font-mono tabular-nums">
                                                {formatMoney(
                                                    l.unit_price_usd,
                                                    "USD",
                                                )}
                                            </td>
                                            <td className="px-5 py-2.5 text-right font-mono font-semibold tabular-nums">
                                                {formatMoney(
                                                    l.line_total_usd,
                                                    "USD",
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="text-xs">
                                    <tr>
                                        <td
                                            colSpan={3}
                                            className="px-5 py-1.5 text-right text-muted"
                                        >
                                            Total HT
                                        </td>
                                        <td className="px-5 py-1.5 text-right font-mono">
                                            {formatMoney(
                                                invoice.total_ht_usd,
                                                "USD",
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <td
                                            colSpan={3}
                                            className="px-5 py-1.5 text-right text-muted"
                                        >
                                            TVA{" "}
                                            {formatNumber(invoice.tax_pct, 0)} %
                                        </td>
                                        <td className="px-5 py-1.5 text-right font-mono">
                                            {formatMoney(
                                                invoice.tax_amount_usd,
                                                "USD",
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <td
                                            colSpan={3}
                                            className="px-5 py-2 text-right font-semibold text-text"
                                        >
                                            Total TTC
                                        </td>
                                        <td className="px-5 py-2 text-right font-mono font-bold">
                                            {formatMoney(
                                                invoice.total_ttc_usd,
                                                "USD",
                                            )}
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                            <p className="px-5 py-3 text-[11px] text-muted">
                                Taux figé : 1 USD = {formatNumber(rate, 2)} CDF
                            </p>
                        </Card>

                        <Card className="p-5 lg:col-span-2">
                            <h2 className="mb-3 font-heading text-sm font-semibold text-text">
                                Encaissements
                            </h2>
                            {invoice.payments.length === 0 ? (
                                <p className="text-xs text-muted">
                                    Aucun paiement reçu pour l&apos;instant.
                                </p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {invoice.payments.map((p) => (
                                        <li
                                            key={p.id}
                                            className="flex items-start justify-between gap-3 py-2.5"
                                        >
                                            <div className="text-xs">
                                                <div className="font-semibold text-text">
                                                    {p.currency === "CDF"
                                                        ? formatMoney(
                                                              p.amount,
                                                              "CDF",
                                                          )
                                                        : formatMoney(
                                                              p.amount_usd,
                                                              "USD",
                                                          )}
                                                    {p.currency === "CDF" && (
                                                        <span className="font-normal text-muted">
                                                            {" "}
                                                            (
                                                            {formatMoney(
                                                                p.amount_usd,
                                                                "USD",
                                                            )}
                                                            )
                                                        </span>
                                                    )}
                                                    {p.is_deposit && (
                                                        <Badge
                                                            tone="accent"
                                                            className="ml-2"
                                                        >
                                                            Acompte
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-muted">
                                                    {fmtDate(p.paid_at)} ·{" "}
                                                    {PAYMENT_METHOD_LABELS[
                                                        p.method
                                                    ] ?? p.method}
                                                    {p.provider
                                                        ? ` — ${p.provider}`
                                                        : ""}
                                                    {p.transaction_reference
                                                        ? ` · réf. ${p.transaction_reference}`
                                                        : ""}
                                                </div>
                                                {p.recorder && (
                                                    <div className="text-[10px] text-muted">
                                                        saisi par{" "}
                                                        {p.recorder.name}
                                                    </div>
                                                )}
                                            </div>
                                            {canManage &&
                                                invoice.status !==
                                                    "cancelled" && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setDeleting(p)
                                                        }
                                                        className="rounded p-1 text-muted hover:text-danger"
                                                        aria-label="Supprimer cet encaissement"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {invoice.payment_terms && (
                                <div className="mt-4 rounded bg-surface-raised p-3 text-[11px] text-muted">
                                    <strong className="text-text">
                                        Conditions :
                                    </strong>{" "}
                                    {invoice.payment_terms}
                                </div>
                            )}
                        </Card>
                    </div>
                </>
            )}

            <Modal
                open={paying}
                onClose={() => setPaying(false)}
                title="Enregistrer un paiement"
                subtitle={`Solde : ${formatMoney(invoice.balance_usd, "USD")} · ${formatMoney(invoice.balance_usd * rate, "CDF")}`}
                maxWidth="max-w-lg"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        payForm.post(
                            routeUrl("invoices.payments.store", invoice.id),
                            {
                                onSuccess: () => setPaying(false),
                                preserveScroll: true,
                            },
                        );
                    }}
                    className="space-y-3"
                >
                    <div className="grid grid-cols-2 gap-3">
                        <SelectField
                            label="Devise reçue"
                            value={payForm.data.currency}
                            onChange={(e) =>
                                setCurrency(e.target.value as "USD" | "CDF")
                            }
                        >
                            <option value="USD">USD</option>
                            <option value="CDF">CDF</option>
                        </SelectField>
                        <InputField
                            label="Montant"
                            unit={payForm.data.currency}
                            type="number"
                            step="0.01"
                            min={0}
                            required
                            value={payForm.data.amount}
                            onChange={(e) =>
                                payForm.setData("amount", e.target.value)
                            }
                            error={payForm.errors.amount}
                            hint={
                                payForm.data.currency === "CDF"
                                    ? `≈ ${formatMoney(amountUsd, "USD")} au taux figé`
                                    : undefined
                            }
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {depositRequestedUsd > 0 &&
                            invoice.payments.length === 0 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        payForm.setData((d) => ({
                                            ...d,
                                            currency: "USD",
                                            amount: depositRequestedUsd.toFixed(
                                                2,
                                            ),
                                        }))
                                    }
                                >
                                    Acompte{" "}
                                    {formatNumber(
                                        invoice.deposit_requested_pct,
                                        0,
                                    )}{" "}
                                    %
                                </Button>
                            )}
                        <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                                payForm.setData((d) => ({
                                    ...d,
                                    currency: "USD",
                                    amount: invoice.balance_usd.toFixed(2),
                                }))
                            }
                        >
                            Solde complet
                        </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <SelectField
                            label="Mode de paiement"
                            value={payForm.data.method}
                            onChange={(e) =>
                                payForm.setData((d) => ({
                                    ...d,
                                    method: e.target.value,
                                    provider:
                                        e.target.value === "mobile_money"
                                            ? "M-Pesa"
                                            : "",
                                }))
                            }
                        >
                            {Object.entries(PAYMENT_METHOD_LABELS).map(
                                ([k, v]) => (
                                    <option key={k} value={k}>
                                        {v}
                                    </option>
                                ),
                            )}
                        </SelectField>
                        {payForm.data.method === "mobile_money" ? (
                            <SelectField
                                label="Opérateur"
                                value={payForm.data.provider}
                                onChange={(e) =>
                                    payForm.setData("provider", e.target.value)
                                }
                            >
                                {MOBILE_MONEY_PROVIDERS.map((p) => (
                                    <option key={p} value={p}>
                                        {p}
                                    </option>
                                ))}
                            </SelectField>
                        ) : (
                            <InputField
                                label="Banque / précision"
                                value={payForm.data.provider}
                                onChange={(e) =>
                                    payForm.setData("provider", e.target.value)
                                }
                                error={payForm.errors.provider}
                            />
                        )}
                        <InputField
                            label="Date du paiement"
                            type="date"
                            required
                            value={payForm.data.paid_at}
                            onChange={(e) =>
                                payForm.setData("paid_at", e.target.value)
                            }
                            error={payForm.errors.paid_at}
                        />
                        <InputField
                            label="Réf. transaction"
                            value={payForm.data.transaction_reference}
                            onChange={(e) =>
                                payForm.setData(
                                    "transaction_reference",
                                    e.target.value,
                                )
                            }
                            error={payForm.errors.transaction_reference}
                            hint="ID SMS Mobile Money, n° de virement…"
                        />
                    </div>
                    <TextareaField
                        label="Note (optionnel)"
                        rows={2}
                        value={payForm.data.notes}
                        onChange={(e) =>
                            payForm.setData("notes", e.target.value)
                        }
                    />
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setPaying(false)}
                        >
                            Annuler
                        </Button>
                        <Button type="submit" loading={payForm.processing}>
                            Enregistrer
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                open={cancelling}
                onClose={() => setCancelling(false)}
                title="Annuler la facture"
                maxWidth="max-w-md"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        cancelForm.post(
                            routeUrl("invoices.cancel", invoice.id),
                            { onSuccess: () => setCancelling(false) },
                        );
                    }}
                    className="space-y-3"
                >
                    <TextareaField
                        label="Motif"
                        rows={3}
                        required
                        value={cancelForm.data.reason}
                        onChange={(e) =>
                            cancelForm.setData("reason", e.target.value)
                        }
                        error={cancelForm.errors.reason}
                    />
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setCancelling(false)}
                        >
                            Retour
                        </Button>
                        <Button
                            type="submit"
                            variant="danger"
                            loading={cancelForm.processing}
                        >
                            Annuler la facture
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleting)}
                onClose={() => setDeleting(null)}
                onConfirm={() => {
                    if (!deleting) return;
                    router.delete(
                        routeUrl("invoices.payments.destroy", [
                            invoice.id,
                            deleting.id,
                        ]),
                        {
                            preserveScroll: true,
                            onFinish: () => setDeleting(null),
                        },
                    );
                }}
                title="Supprimer cet encaissement ?"
                message="Le solde et le statut de la facture seront recalculés. L'opération est journalisée."
                confirmLabel="Supprimer"
                tone="danger"
            />
        </AppLayout>
    );
}
