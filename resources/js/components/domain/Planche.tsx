/**
 * Composants de signature « Planche Vive » (docs/DESIGN.md §5 Signature) :
 * statut de run écrit (PASS / WARN / FAIL), cartouche de planche, cotations installé ≥ requis,
 * schéma de principe animé et profil de charge 24 h.
 * Règle : n'afficher que des valeurs issues des runs ; une donnée absente s'affiche « à calculer ».
 */
import React from 'react';
import type { CalculationRun } from '@/types';
import { formatNumber } from '@/lib/format';

type RunStatus = CalculationRun['status'] | null | undefined;

const STATUS_MARK: Record<string, { code: string; label: string; className: string }> = {
    valid: { code: 'PASS', label: 'Valide', className: 'text-success' },
    valid_with_warnings: { code: 'WARN', label: 'Valide avec alertes', className: 'text-warning' },
    incomplete: { code: 'MISS', label: 'Données manquantes', className: 'text-warning' },
    incomplete_missing_data: { code: 'MISS', label: 'Données manquantes', className: 'text-warning' },
    invalid: { code: 'FAIL', label: 'Erreur critique', className: 'text-danger' },
    invalid_engineering_error: { code: 'FAIL', label: 'Erreur critique', className: 'text-danger' },
};

/** Statut de run écrit en mono : la couleur n'est jamais le seul porteur d'information. */
export function StatusMark({ status }: { status: RunStatus }) {
    const meta = status ? STATUS_MARK[status] : undefined;
    if (!meta) {
        return (
            <span className="font-mono text-[11px] font-semibold tracking-wider text-muted" title="Non calculé">
                —<span className="sr-only">Non calculé</span>
            </span>
        );
    }
    return (
        <span className={`font-mono text-[11px] font-semibold tracking-wider ${meta.className}`} title={meta.label}>
            {meta.code}
            <span className="sr-only"> — {meta.label}</span>
        </span>
    );
}

/** Cartouche de planche : colonne de droite pleine hauteur (empilée sous le contenu en dessous de 1024 px). */
export function Cartouche({ children, footer, className = '' }: { children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
    return (
        <aside
            aria-label="Cartouche de l'étude"
            className={`flex flex-col border border-border bg-surface lg:sticky lg:top-[72px] lg:self-start ${className}`}
        >
            <div className="divide-y divide-border">{children}</div>
            {footer}
        </aside>
    );
}

export function CartoucheCell({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="px-4 py-3">
            <div className="mono-label">{label}</div>
            <div className="mt-1">{children}</div>
        </div>
    );
}

export function CartoucheFigure({ label, value, unit, sub }: { label: string; value: string | null; unit: string; sub?: string | null }) {
    return (
        <CartoucheCell label={label}>
            {value === null ? (
                <span className="text-sm text-muted">À calculer</span>
            ) : (
                <>
                    <span className="font-heading text-[2.1rem] leading-none font-extrabold tracking-tight tabular-nums">{value}</span>{' '}
                    <span className="font-mono text-xs text-muted">{unit}</span>
                    {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
                </>
            )}
        </CartoucheCell>
    );
}

export interface StudyIndexEntry {
    key: string;
    label: string;
    status: RunStatus;
    href?: string;
    onSelect?: () => void;
    current?: boolean;
}

/** Index de l'étude : une ligne par module de calcul avec son statut écrit. */
export function StudyIndex({ entries }: { entries: StudyIndexEntry[] }) {
    return (
        <ol className="space-y-0.5">
            {entries.map((e) => {
                const content = (
                    <>
                        <span className={e.current ? 'font-bold' : ''}>{e.label}</span>
                        <StatusMark status={e.status} />
                    </>
                );
                const cls = `flex min-h-[30px] w-full items-center justify-between gap-2 rounded px-1 text-left text-sm ${
                    e.current ? 'bg-primary-soft' : ''
                }`;
                return (
                    <li key={e.key}>
                        {e.onSelect ? (
                            <button type="button" onClick={e.onSelect} aria-current={e.current ? 'step' : undefined} className={`${cls} cursor-pointer hover:bg-surface-raised`}>
                                {content}
                            </button>
                        ) : e.href ? (
                            <a href={e.href} className={`${cls} hover:bg-surface-raised`}>
                                {content}
                            </a>
                        ) : (
                            <div className={cls}>{content}</div>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}

const TONE_BAR = { pv: 'bg-energy-pv', storage: 'bg-energy-storage', load: 'bg-energy-load' } as const;

/**
 * Cotation « installé ≥ requis » : ligne de cote dont la longueur est proportionnelle,
 * avec verdict écrit. N'est rendue que si les deux valeurs sont connues.
 */
export function DimensionLine({
    label,
    installed,
    required,
    unit,
    decimals = 2,
    tone = 'pv',
}: {
    tone?: 'pv' | 'storage' | 'load';
    label: string;
    installed: number | null | undefined;
    required: number | null | undefined;
    unit: string;
    decimals?: number;
}) {
    if (installed === null || installed === undefined || required === null || required === undefined || required <= 0) return null;
    const ok = installed >= required;
    const max = Math.max(installed, required);
    const reqPct = (required / max) * 100;
    const instPct = (installed / max) * 100;
    return (
        <div className="text-xs">
            <div className="flex items-baseline justify-between gap-2">
                <span className="mono-label">{label}</span>
                <span className={`font-mono font-semibold ${ok ? 'text-success' : 'text-danger'}`}>
                    {ok ? 'PASS' : 'FAIL'} · {formatNumber(installed, decimals)} {ok ? '≥' : '<'} {formatNumber(required, decimals)} {unit}
                </span>
            </div>
            <div className="relative mt-2 h-4" aria-hidden="true">
                <div className="absolute top-0 left-0 h-1.5 border-x border-annotation" style={{ width: `${reqPct}%` }}>
                    <div className="absolute inset-x-0 top-[3px] border-t border-dashed border-annotation" />
                </div>
                <div className={`absolute top-2.5 left-0 h-1.5 ${TONE_BAR[tone]}`} style={{ width: `${instPct}%` }} />
            </div>
            <div className="mt-0.5 flex justify-between font-mono text-[10px] text-muted">
                <span>requis</span>
                <span>installé</span>
            </div>
        </div>
    );
}

/** Profil de charge 24 h (sortie hourly_profile_w du bilan énergétique). */
export function LoadProfile({ hourlyW, height = 140 }: { hourlyW: number[] | null | undefined; height?: number }) {
    if (!hourlyW || hourlyW.length !== 24) {
        return <p className="text-xs text-muted">Profil horaire disponible après le bilan énergétique.</p>;
    }
    const w = 720;
    const left = 44;
    const base = height - 16;
    const max = Math.max(...hourlyW, 1);
    const bw = (w - left) / 24;
    const ticks = [0, max / 2, max];
    return (
        <figure>
            <svg viewBox={`0 0 ${w} ${height}`} className="h-auto w-full" role="img" aria-label={`Profil de charge horaire, pointe ${formatNumber(max, 0)} W`}>
                {ticks.map((t) => {
                    const y = base - (t / max) * (base - 6);
                    return (
                        <g key={t}>
                            <line x1={left} x2={w} y1={y} y2={y} stroke="var(--brand-grid)" />
                            <text x="0" y={y + 3} fontSize="9" fontFamily="var(--font-mono)" fill="var(--brand-annotation)">
                                {formatNumber(t / 1000, 1)} kW
                            </text>
                        </g>
                    );
                })}
                {hourlyW.map((v, i) => {
                    const h = (v / max) * (base - 6);
                    return (
                        <g key={i}>
                            <rect x={left + i * bw + 2} y={base - h} width={bw - 4} height={h} fill="var(--brand-energy-load)">
                                <title>{`${String(i).padStart(2, '0')} h : ${formatNumber(v, 0)} W`}</title>
                            </rect>
                            {i % 6 === 0 && (
                                <text x={left + i * bw + 2} y={height - 3} fontSize="9" fontFamily="var(--font-mono)" fill="var(--brand-annotation)">
                                    {String(i).padStart(2, '0')} h
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>
        </figure>
    );
}

export interface EnergyFlowData {
    pv?: { kwp: number; panelCount?: number | null; panelWp?: number | null } | null;
    inverter?: { label: string; details?: string[] } | null;
    battery?: { kwh: number; modules?: number | null; busV?: number | null } | null;
    load?: { dailyKwh: number; peakW?: number | null } | null;
}

function Block({ x, y, w, h, title, lines, missing }: { x: number; y: number; w: number; h: number; title: string; lines: string[]; missing?: boolean }) {
    return (
        <g>
            <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill="var(--brand-surface)"
                stroke={missing ? 'var(--brand-border-strong)' : 'var(--brand-text)'}
                strokeWidth="1.5"
                strokeDasharray={missing ? '4 4' : undefined}
            />
            <text x={x + 12} y={y + 20} fontSize="11" fontFamily="var(--font-mono)" fontWeight="600" fill="var(--brand-text)" letterSpacing="0.06em">
                {title}
            </text>
            {(missing ? ['À calculer'] : lines).map((l, i) => (
                <text key={l} x={x + 12} y={y + 38 + i * 15} fontSize="11" fontFamily="var(--font-mono)" fill={missing ? 'var(--brand-text-muted)' : 'var(--brand-annotation)'}>
                    {l}
                </text>
            ))}
        </g>
    );
}

/** Schéma de principe PV → onduleur → batteries / charges, flux animés aux couleurs de l'énergie. */
export function EnergyFlowDiagram({ data }: { data: EnergyFlowData }) {
    const { pv, inverter, battery, load } = data;
    const flow = (d: string, color: string, active: boolean) => (
        <path
            d={d}
            fill="none"
            stroke={active ? color : 'var(--brand-border-strong)'}
            strokeWidth="2.5"
            className={active ? 'sc-flow' : undefined}
            strokeDasharray={active ? undefined : '3 5'}
        />
    );
    const pvLines = pv
        ? [
              `${formatNumber(pv.kwp, 2)} kWc`,
              ...(pv.panelCount && pv.panelWp ? [`${formatNumber(pv.panelCount, 0)} × ${formatNumber(pv.panelWp, 0)} Wc`] : []),
          ]
        : [];
    const invLines = inverter ? [inverter.label, ...(inverter.details ?? [])] : [];
    const batLines = battery
        ? [
              `${formatNumber(battery.kwh, 2)} kWh installés`,
              ...(battery.modules ? [`${formatNumber(battery.modules, 0)} module(s)${battery.busV ? ` · ${formatNumber(battery.busV, 0)} V` : ''}`] : []),
          ]
        : [];
    const loadLines = load ? [`${formatNumber(load.dailyKwh, 2)} kWh/j`, ...(load.peakW ? [`pointe ${formatNumber(load.peakW, 0)} W`] : [])] : [];

    return (
        <figure className="bg-tech-grid border border-border">
            {/* Petits écrans : chaîne énergétique empilée, lisible sans zoom. */}
            <ol className="space-y-2 p-3 md:hidden" aria-label="Chaîne énergétique du système">
                {[
                    { title: 'Champ PV', lines: pvLines, color: 'bg-energy-pv' },
                    { title: 'Onduleur', lines: invLines, color: 'bg-energy-conversion' },
                    { title: 'Batteries', lines: batLines, color: 'bg-energy-storage' },
                    { title: 'Charges AC', lines: loadLines, color: 'bg-energy-load' },
                ].map((b) => (
                    <li key={b.title} className="flex gap-3 border border-border bg-surface p-3">
                        <span aria-hidden="true" className={`mt-1 h-3 w-3 shrink-0 ${b.color}`} />
                        <div className="min-w-0">
                            <div className="mono-label text-text">{b.title}</div>
                            {(b.lines.length ? b.lines : ['À calculer']).map((l) => (
                                <div key={l} className="font-mono text-xs text-annotation">
                                    {l}
                                </div>
                            ))}
                        </div>
                    </li>
                ))}
            </ol>
            <svg viewBox="0 0 900 270" className="hidden h-auto w-full md:block" role="img" aria-label="Schéma de principe du système dimensionné">
                <g aria-hidden="true">
                    {/* Pictogramme champ PV */}
                    {[0, 1, 2, 3].map((i) => (
                        <g key={i} stroke="var(--brand-text)" strokeWidth="1.2" fill="none">
                            <rect x={24 + i * 34} y={22} width={28} height={40} />
                            <path d={`M${24 + i * 34} 36 l28 -8`} />
                        </g>
                    ))}
                </g>
                <Block x={24} y={72} w={200} h={78} title="CHAMP PV" lines={pvLines} missing={!pv} />
                <Block x={350} y={86} w={210} h={90} title="ONDULEUR" lines={invLines} missing={!inverter} />
                <Block x={350} y={196} w={210} h={64} title="BATTERIES" lines={batLines} missing={!battery} />
                <Block x={676} y={92} w={200} h={78} title="CHARGES AC" lines={loadLines} missing={!load} />
                {flow('M224 111 H350', 'var(--brand-energy-pv)', Boolean(pv && inverter))}
                {flow('M455 176 V196', 'var(--brand-energy-storage)', Boolean(inverter && battery))}
                {flow('M560 131 H676', 'var(--brand-energy-load)', Boolean(inverter && load))}
                <g transform="translate(676 22)" fontSize="10" fontFamily="var(--font-mono)">
                    {[
                        ['PV', 'var(--brand-energy-pv)'],
                        ['Stockage', 'var(--brand-energy-storage)'],
                        ['Charges', 'var(--brand-energy-load)'],
                    ].map(([l, c], i) => (
                        <g key={l} transform={`translate(0 ${i * 15})`}>
                            <path d="M0 0 h18" stroke={c} strokeWidth="2.5" strokeDasharray="6 3" />
                            <text x="24" y="4" fill="var(--brand-text)">
                                {l}
                            </text>
                        </g>
                    ))}
                </g>
            </svg>
        </figure>
    );
}
