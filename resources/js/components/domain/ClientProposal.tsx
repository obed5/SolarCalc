/**
 * Registre « Papier » (DIR-06) : présentation client éditoriale d'un devis ou d'une facture.
 * Toujours rendu en thème clair (.theme-paper), quel que soit le thème de l'application,
 * pour que l'écran corresponde au PDF remis au client.
 * Règle : toutes les phrases sont assemblées à partir des données du document ; rien n'est inventé.
 */
import React from "react";
import {
    formatMoney,
    formatNumber,
    QUOTATION_CATEGORY_LABELS,
} from "@/lib/format";
import { formatYears } from "@/components/domain/FinancialSummary";

export interface ProposalLine {
    id: number;
    category?: string;
    description: string;
    unit: string;
    quantity: number;
    line_total_usd: number;
}

export interface ProposalCheck {
    severity: "error" | "warning" | "info" | "ok";
    message: string;
    building_code: string | null;
}

export function EditorialHeader({
    kicker,
    title,
    lede,
}: {
    kicker: string;
    title: React.ReactNode;
    lede?: React.ReactNode;
}) {
    return (
        <header>
            <div className="font-mono text-[11px] tracking-[0.14em] text-accent uppercase">
                {kicker}
            </div>
            <h2 className="mt-2 font-editorial text-4xl leading-[1.05] font-normal text-text sm:text-5xl">
                {title}
            </h2>
            {lede && (
                <p className="mt-4 max-w-2xl font-editorial text-lg leading-relaxed text-muted">
                    {lede}
                </p>
            )}
        </header>
    );
}

const CHECK_MARK: Record<
    ProposalCheck["severity"],
    { mark: string; cls: string }
> = {
    ok: { mark: "✓", cls: "text-success" },
    info: { mark: "i", cls: "text-info" },
    warning: { mark: "!", cls: "text-warning" },
    error: { mark: "×", cls: "text-danger" },
};

export function ClientProposal({
    documentLabel,
    reference,
    clientName,
    projectName,
    lines,
    totalHtUsd,
    taxPct,
    taxUsd,
    totalTtcUsd,
    totalTtcCdf,
    rateUsdCdf,
    paybackYears,
    checks = [],
    aside,
}: {
    documentLabel: string;
    reference: string;
    clientName?: string | null;
    projectName?: string | null;
    lines: ProposalLine[];
    totalHtUsd: number;
    taxPct: number;
    taxUsd: number;
    totalTtcUsd: number;
    totalTtcCdf: number;
    rateUsdCdf: number;
    paybackYears?: number | null;
    checks?: ProposalCheck[];
    aside?: React.ReactNode;
}) {
    // Devis : regroupement par nature de poste. Facture (sans catégorie) : liste des lignes.
    const grouped = lines.length > 0 && lines.every((l) => !!l.category);
    // La note sur la main-d'œuvre et le transport n'a de sens que s'ils ne figurent pas déjà parmi les lignes.
    const servicesListed = lines.some((l) => l.category === 'labor' || l.category === 'transport');
    const groups = lines.reduce<
        Record<string, { count: number; total: number }>
    >((acc, l) => {
        const g = (acc[l.category ?? l.description] ??= { count: 0, total: 0 });
        g.count += 1;
        g.total += Number(l.line_total_usd) || 0;
        return acc;
    }, {});
    const groupEntries = Object.entries(groups).sort(
        (a, b) => b[1].total - a[1].total,
    );
    const shownChecks = checks.filter((c) => c.severity !== "info");

    const lede = [
        `${formatNumber(lines.length, 0)} poste(s) chiffré(s)`,
        clientName ? `pour ${clientName}` : null,
        `— total ${formatMoney(totalTtcUsd, "USD")} TTC, soit environ ${formatMoney(Math.round(totalTtcCdf), "CDF")} au taux de ${formatNumber(rateUsdCdf, 0)} CDF pour 1 USD.`,
    ]
        .filter(Boolean)
        .join(" ");

    return (
        <section
            className="theme-paper border border-border"
            aria-label={`${documentLabel} — présentation client`}
        >
            <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0">
                    <EditorialHeader
                        kicker={`${documentLabel} · ${reference}${projectName ? ` · ${projectName}` : ""}`}
                        title={
                            clientName ? (
                                <>
                                    {clientName},{" "}
                                    <i>votre installation solaire</i>
                                </>
                            ) : (
                                <i>Votre installation solaire</i>
                            )
                        }
                        lede={lede}
                    />

                    <div className="mt-8 border-t-[1.5px] border-rule pt-3">
                        <div className="font-mono text-[11px] tracking-[0.14em] text-text uppercase">
                            {documentLabel === 'Facture' ? 'Ce que comprend la facture' : 'Ce que comprend la proposition'}
                        </div>
                        {!grouped && (
                            <table className="mt-3 w-full text-sm">
                                <caption className="sr-only">
                                    Lignes du document
                                </caption>
                                <thead>
                                    <tr className="border-b border-border text-left font-mono text-[11px] tracking-wider text-muted uppercase">
                                        <th
                                            scope="col"
                                            className="py-2 font-medium"
                                        >
                                            Désignation
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2 text-right font-medium"
                                        >
                                            Qté
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2 text-right font-medium"
                                        >
                                            Montant HT
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {lines.map((l) => (
                                        <tr
                                            key={l.id}
                                            className="border-b border-border"
                                        >
                                            <td className="py-2.5">
                                                {l.description}
                                            </td>
                                            <td className="py-2.5 text-right whitespace-nowrap tabular-nums">
                                                {formatNumber(l.quantity, 0, 2)}{" "}
                                                {l.unit}
                                            </td>
                                            <td className="py-2.5 text-right tabular-nums">
                                                {formatMoney(
                                                    l.line_total_usd,
                                                    "USD",
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {grouped && (
                            <table className="mt-3 w-full text-sm">
                                <caption className="sr-only">
                                    Répartition du montant hors taxes par nature
                                    de poste
                                </caption>
                                <thead>
                                    <tr className="border-b border-border text-left font-mono text-[11px] tracking-wider text-muted uppercase">
                                        <th
                                            scope="col"
                                            className="py-2 font-medium"
                                        >
                                            Nature
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2 text-right font-medium"
                                        >
                                            Postes
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2 text-right font-medium"
                                        >
                                            Montant HT
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {groupEntries.map(([cat, g]) => (
                                        <tr
                                            key={cat}
                                            className="border-b border-border"
                                        >
                                            <td className="py-2.5">
                                                {QUOTATION_CATEGORY_LABELS[
                                                    cat
                                                ] ?? cat}
                                            </td>
                                            <td className="py-2.5 text-right tabular-nums">
                                                {g.count}
                                            </td>
                                            <td className="py-2.5 text-right tabular-nums">
                                                {formatMoney(g.total, "USD")}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {grouped && !servicesListed && (
                            <p className="mt-2 text-xs text-muted">
                                Les montants par poste n&apos;incluent ni la
                                main-d&apos;œuvre ni le transport ni la marge,
                                intégrés au total hors taxes.
                            </p>
                        )}
                    </div>
                </div>

                <aside className="border-border lg:border-l lg:pl-8">
                    <div className="font-mono text-[11px] tracking-[0.14em] text-accent uppercase">
                        Investissement
                    </div>
                    <div className="mt-1 font-editorial text-4xl leading-none whitespace-nowrap tabular-nums">
                        {formatMoney(totalTtcUsd, "USD")}
                    </div>
                    <div className="mt-1 text-sm text-muted">
                        TTC · ≈ {formatMoney(Math.round(totalTtcCdf), "CDF")}
                    </div>
                    <dl className="mt-4 space-y-1 text-sm">
                        <div className="flex justify-between gap-2">
                            <dt className="text-muted">Total HT</dt>
                            <dd className="tabular-nums">
                                {formatMoney(totalHtUsd, "USD")}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-muted">
                                TVA {formatNumber(taxPct, 1)} %
                            </dt>
                            <dd className="tabular-nums">
                                {formatMoney(taxUsd, "USD")}
                            </dd>
                        </div>
                    </dl>

                    {paybackYears !== undefined && paybackYears !== null && (
                        <p className="mt-6 font-editorial text-xl leading-snug italic">
                            Retour sur investissement estimé :{" "}
                            {formatYears(paybackYears)}.
                        </p>
                    )}

                    {shownChecks.length > 0 && (
                        <div className="mt-6">
                            <div className="font-mono text-[11px] tracking-[0.14em] text-text uppercase">
                                Ce que nous avons vérifié
                            </div>
                            <ul className="mt-2">
                                {shownChecks.map((c, i) => {
                                    const m = CHECK_MARK[c.severity];
                                    return (
                                        <li
                                            key={i}
                                            className="flex gap-2.5 border-b border-border py-2 text-sm"
                                        >
                                            <b
                                                aria-hidden="true"
                                                className={`w-3 shrink-0 ${m.cls}`}
                                            >
                                                {m.mark}
                                            </b>
                                            <span>
                                                {c.building_code && (
                                                    <span className="font-mono text-xs">
                                                        [{c.building_code}]{" "}
                                                    </span>
                                                )}
                                                {c.message}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
                    {aside}
                </aside>
            </div>
        </section>
    );
}
