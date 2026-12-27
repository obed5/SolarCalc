import React from 'react';
import { formatMoney, formatNumber } from '@/lib/format';

export interface MonthlySales {
    month: string;
    invoiced_usd: number;
    collected_usd: number;
}

const SERIES = [
    { key: 'invoiced_usd', label: 'Facturé', color: 'var(--brand-series-1)' },
    { key: 'collected_usd', label: 'Encaissé', color: 'var(--brand-series-2)' },
] as const;

function monthLabel(month: string, style: 'short' | 'long'): string {
    const [year, m] = month.split('-').map(Number);
    return new Intl.DateTimeFormat('fr-FR', style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' }).format(
        new Date(year, m - 1, 1)
    );
}

/** Plafond d'axe « rond » dont la moitié reste ronde. */
function niceCeiling(max: number): number {
    const magnitude = 10 ** Math.floor(Math.log10(max));
    return ([1, 2, 4, 6, 8, 10].find((step) => step * magnitude >= max) ?? 10) * magnitude;
}

/** Facturé / encaissé par mois. Barres HTML : évite de charger Recharts sur la page d'accueil. */
export function MonthlySalesChart({ data }: { data: MonthlySales[] }) {
    const max = Math.max(...data.flatMap((d) => [d.invoiced_usd, d.collected_usd]));

    if (max <= 0) {
        return <p className="px-5 py-10 text-center text-xs text-muted">Aucune facture ni aucun paiement sur les {data.length} derniers mois.</p>;
    }

    const top = niceCeiling(max);
    const columns = { gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` };
    const total = (key: (typeof SERIES)[number]['key']) => data.reduce((sum, d) => sum + d[key], 0);

    return (
        <div className="p-5">
            <ul className="mb-4 flex flex-wrap gap-4 text-xs text-text">
                {SERIES.map((s) => (
                    <li key={s.key} className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-2.5 w-2.5" style={{ background: s.color }} />
                        {s.label} : <span className="font-semibold tabular-nums">{formatMoney(total(s.key))}</span>
                    </li>
                ))}
            </ul>

            <div className="flex gap-2" aria-hidden="true">
                <div className="flex h-40 flex-col justify-between text-right font-mono text-[11px] leading-none text-muted tabular-nums">
                    {[top, top / 2, 0].map((tick) => (
                        <span key={tick}>{formatNumber(tick, 0)}</span>
                    ))}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="relative h-40">
                        {['0%', '50%', '100%'].map((position) => (
                            <span key={position} className="absolute inset-x-0 border-t border-border" style={{ top: position }} />
                        ))}
                        <div className="absolute inset-0 grid" style={columns}>
                            {data.map((d, index) => (
                                <div key={d.month} className="group relative flex h-full items-end justify-center gap-0.5 hover:bg-text/5">
                                    {SERIES.map((s) => (
                                        <span
                                            key={s.key}
                                            className="w-full max-w-5 rounded-t-[4px]"
                                            style={{ height: `${(d[s.key] / top) * 100}%`, background: s.color }}
                                        />
                                    ))}
                                    <div
                                        className={`pointer-events-none absolute top-0 z-10 hidden border border-border-strong bg-surface-raised px-3 py-2 text-xs whitespace-nowrap text-text group-hover:block ${
                                            index < data.length / 2 ? 'left-0' : 'right-0'
                                        }`}
                                    >
                                        <div className="mb-1 font-semibold">{monthLabel(d.month, 'long')}</div>
                                        {SERIES.map((s) => (
                                            <div key={s.key} className="flex items-center gap-1.5 tabular-nums">
                                                <span className="h-2 w-2" style={{ background: s.color }} />
                                                {s.label} : {formatMoney(d[s.key])}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="mt-2 grid text-center text-[11px] text-muted" style={columns}>
                        {data.map((d, index) => (
                            // Au-delà de six mois, un libellé sur deux sur petit écran.
                            <span key={d.month} className={data.length > 6 && index % 2 === 0 ? 'invisible sm:visible' : undefined}>
                                {monthLabel(d.month, 'short')}
                            </span>
                        ))}
                    </div>
                </div>
            </div>

            <details className="mt-4 text-xs">
                <summary className="cursor-pointer font-semibold text-primary">Voir les chiffres</summary>
                <table className="mt-2 w-full text-left tabular-nums">
                    <caption className="sr-only">Montants facturés et encaissés par mois, en USD</caption>
                    <thead>
                        <tr className="border-b border-border text-muted">
                            <th scope="col" className="py-1.5 font-medium">Mois</th>
                            {SERIES.map((s) => (
                                <th key={s.key} scope="col" className="py-1.5 text-right font-medium">{s.label}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((d) => (
                            <tr key={d.month} className="border-b border-border last:border-0">
                                <th scope="row" className="py-1.5 font-normal">{monthLabel(d.month, 'long')}</th>
                                {SERIES.map((s) => (
                                    <td key={s.key} className="py-1.5 text-right">{formatMoney(d[s.key])}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </details>
        </div>
    );
}
