import React from 'react';
import {
    Bar,
    CartesianGrid,
    ComposedChart,
    Legend,
    Line,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { Card, KpiCard } from '@/components/ui/Primitives';
import { formatMoney, formatNumber } from '@/lib/format';

export interface FinancialCashflow {
    year: number;
    solar_kwh: number;
    savings: number;
    maintenance: number;
    replacements: number;
    replacement_items: string[];
    net: number;
    cumulative: number;
}

export interface FinancialOutputs {
    currency?: string;
    annual_consumption_kwh?: number;
    baseline_annual_cost?: number;
    baseline_grid_cost?: number;
    baseline_generator_cost?: number;
    baseline_generator_liters?: number;
    grid_share_pct?: number;
    generator_share_pct?: number;
    unserved_share_pct?: number;
    investment?: number;
    year1_savings?: number;
    year1_net_savings?: number;
    payback_years?: number | null;
    simple_payback_years?: number | null;
    npv?: number;
    irr_pct?: number | null;
    lcoe_per_kwh?: number | null;
    net_gain?: number;
    roi_pct?: number;
    co2_avoided_year1_kg?: number;
    co2_avoided_total_t?: number;
    analysis_years?: number;
    cashflows?: FinancialCashflow[];
}

export function formatYears(value: number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    const years = Math.floor(value);
    const months = Math.round((value - years) * 12);
    if (months === 12) return `${years + 1} ans`;
    return months > 0 ? `${years} ans ${months} mois` : `${years} ans`;
}

/** Synthèse de rentabilité partagée (étude solaire, devis, mode rapide). Montants en USD. */
export function FinancialSummary({
    outputs,
    rateUsdCdf,
    compact = false,
}: {
    outputs: FinancialOutputs;
    rateUsdCdf?: number;
    compact?: boolean;
}) {
    const usd = (v: number | null | undefined) => formatMoney(v ?? 0, 'USD');
    const cdf = (v: number | null | undefined) =>
        rateUsdCdf ? `≈ ${formatMoney((v ?? 0) * rateUsdCdf, 'CDF')}` : undefined;
    const years = outputs.analysis_years ?? 25;

    const chartData = (outputs.cashflows ?? []).map((c) => ({
        year: `A${c.year}`,
        net: c.net,
        cumulative: c.cumulative,
        replacements: c.replacements > 0 ? -c.replacements : 0,
    }));

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                    label="Retour sur investissement"
                    value={formatYears(outputs.payback_years)}
                    sublabel={
                        outputs.payback_years === null || outputs.payback_years === undefined
                            ? `Non remboursé sur ${years} ans`
                            : 'remplacements compris'
                    }
                    tone={outputs.payback_years === null || outputs.payback_years === undefined ? 'danger' : 'accent'}
                />
                <KpiCard
                    label="Économie nette 1re année"
                    value={usd(outputs.year1_net_savings)}
                    sublabel={cdf(outputs.year1_net_savings)}
                    tone="success"
                />
                <KpiCard
                    label={`Gain net sur ${years} ans`}
                    value={usd(outputs.net_gain)}
                    sublabel={`soit ${formatNumber(outputs.roi_pct ?? 0, 0)} % de l'investissement`}
                    tone="primary"
                />
                <KpiCard
                    label="CO₂ évité"
                    value={formatNumber(outputs.co2_avoided_total_t ?? 0, 1)}
                    unit="t"
                    sublabel={`${formatNumber(outputs.co2_avoided_year1_kg ?? 0, 0)} kg la 1re année`}
                    tone="info"
                />
            </div>

            {!compact && (
                <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <KpiCard
                            label="Coût actuel de l'énergie"
                            value={usd(outputs.baseline_annual_cost)}
                            unit="/an"
                            sublabel={
                                outputs.baseline_generator_liters
                                    ? `dont ${formatNumber(outputs.baseline_generator_liters, 0)} L de gazole`
                                    : `réseau : ${formatNumber(outputs.grid_share_pct ?? 0, 0)} % du temps`
                            }
                            tone="warning"
                        />
                        <KpiCard label="Valeur actuelle nette" value={usd(outputs.npv)} tone="neutral" />
                        <KpiCard
                            label="Taux de rentabilité interne"
                            value={outputs.irr_pct !== null && outputs.irr_pct !== undefined ? formatNumber(outputs.irr_pct, 1) : '—'}
                            unit="%"
                            tone="neutral"
                        />
                        <KpiCard
                            label="Coût du kWh solaire"
                            value={outputs.lcoe_per_kwh !== null && outputs.lcoe_per_kwh !== undefined ? formatNumber(outputs.lcoe_per_kwh, 3) : '—'}
                            unit="USD/kWh"
                            sublabel="actualisé, sur la durée d'analyse"
                            tone="neutral"
                        />
                    </div>

                    {chartData.length > 0 && (
                        <Card className="p-5">
                            <h3 className="mb-3 font-heading text-sm font-semibold text-text">
                                Trésorerie cumulée sur {years} ans (USD)
                            </h3>
                            <div className="h-64 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={chartData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--brand-border)" />
                                        <XAxis dataKey="year" tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} />
                                        <YAxis tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} />
                                        <Tooltip formatter={(v) => formatMoney(Number(v ?? 0), 'USD')} />
                                        <Legend />
                                        <ReferenceLine y={0} stroke="var(--brand-annotation)" />
                                        <Bar dataKey="net" name="Flux net annuel" fill="var(--brand-primary)" />
                                        <Bar dataKey="replacements" name="Remplacements" fill="var(--brand-danger)" />
                                        <Line type="monotone" dataKey="cumulative" name="Cumul (investissement déduit)" stroke="var(--brand-text)" strokeWidth={2.5} dot={false} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    )}
                </>
            )}
        </div>
    );
}
