import React, { useState } from 'react';
import {
    AlertOctagon,
    AlertTriangle,
    BookOpen,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    HelpCircle,
    Info,
} from '@/components/ui/icons';
import type { CalculationRun } from '@/types';
import { Badge, Card } from '@/components/ui/Primitives';
import { StandardRefs } from '@/components/domain/StandardRefs';
import { formatDateTime, RUN_STATUS_META } from '@/lib/format';

export interface FormulaReference {
    code: string;
    name: string;
    expression: string;
    variables?: string;
    validity_conditions?: string;
    limits?: string;
    standard_ref?: string;
}

export function IssuePanel({
    run,
    title = 'Diagnostics, hypothèses & formules',
}: {
    run: (CalculationRun & { formulas_json?: FormulaReference[] | null }) | null;
    title?: string;
}) {
    const [showFormulas, setShowFormulas] = useState(false);

    if (!run) {
        return (
            <Card className="p-4">
                <div className="flex items-center gap-2 text-xs text-muted">
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Aucun calcul exécuté pour ce module. Lancez le calcul pour générer une version horodatée.</span>
                </div>
            </Card>
        );
    }

    const meta = RUN_STATUS_META[run.status] ?? { label: run.status, tone: 'neutral' as const };
    const formulas = Array.isArray(run.formulas_json) ? run.formulas_json : [];

    return (
        <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-sm font-semibold text-text">{title}</h3>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className="rounded bg-surface-raised px-2 py-0.5 font-mono text-xs text-muted">
                        v{run.version_number}
                    </span>
                </div>
                <span className="font-mono text-xs text-muted tabular-nums">
                    Moteur v{run.engine_version} · {formatDateTime(run.created_at)}
                </span>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
                {(run.standards?.length ?? 0) > 0 && <StandardRefs standards={run.standards ?? []} />}

                {run.errors_json.length > 0 && (
                    <div className="rounded border border-danger/30 border-l-3 border-l-danger bg-danger-soft p-3">
                        <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-danger">
                            <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                            Erreurs critiques d&apos;ingénierie ({run.errors_json.length})
                        </div>
                        <ul className="space-y-1 text-text">
                            {run.errors_json.map((item, idx) => (
                                <li key={`${item.code}-${idx}`} className="flex gap-2">
                                    <span className="shrink-0 font-mono font-semibold text-danger">[{item.code}]</span>
                                    <span>{item.message}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.missing_data_json.length > 0 && (
                    <div className="rounded border border-warning/30 border-l-3 border-l-warning bg-warning-soft p-3">
                        <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-warning">
                            <HelpCircle className="h-4 w-4" aria-hidden="true" />
                            Données manquantes ({run.missing_data_json.length})
                        </div>
                        <ul className="space-y-1 text-text">
                            {run.missing_data_json.map((item, idx) => (
                                <li key={`${item.code}-${idx}`} className="flex gap-2">
                                    <span className="shrink-0 font-mono font-semibold text-warning">[{item.code}]</span>
                                    <span>{item.message}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.warnings_json.length > 0 && (
                    <div className="rounded border border-accent/30 border-l-3 border-l-accent bg-accent-soft p-3">
                        <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-accent">
                            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                            Avertissements ({run.warnings_json.length})
                        </div>
                        <ul className="space-y-1 text-text">
                            {run.warnings_json.map((item, idx) => (
                                <li key={`${item.code}-${idx}`} className="flex gap-2">
                                    <span className="shrink-0 font-mono font-semibold text-accent">[{item.code}]</span>
                                    <span>{item.message}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.assumptions_json.length > 0 && (
                    <div className="rounded border border-border bg-bg p-3">
                        <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-text">
                            <Info className="h-4 w-4 text-primary" aria-hidden="true" />
                            Hypothèses appliquées ({run.assumptions_json.length})
                        </div>
                        <ul className="space-y-1 text-muted">
                            {run.assumptions_json.map((item, idx) => (
                                <li key={`${item.code}-${idx}`} className="flex gap-2">
                                    <span className="shrink-0 font-mono text-text">•</span>
                                    <span>{item.message}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.errors_json.length === 0 &&
                    run.missing_data_json.length === 0 &&
                    run.warnings_json.length === 0 && (
                        <div className="flex items-center gap-2 rounded border border-success/30 border-l-3 border-l-success bg-success-soft px-3 py-2 text-success">
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="font-medium">
                                Aucune erreur ni donnée bloquante détectée selon les hypothèses et le référentiel sélectionnés.
                            </span>
                        </div>
                    )}

                {formulas.length > 0 && (
                    <div className="rounded border border-border bg-surface">
                        <button
                            type="button"
                            onClick={() => setShowFormulas((v) => !v)}
                            className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left font-medium text-primary hover:bg-surface-raised"
                        >
                            <span className="flex items-center gap-1.5">
                                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                Formules documentées, conditions de validité & limites ({formulas.length})
                            </span>
                            {showFormulas ? (
                                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                            ) : (
                                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            )}
                        </button>
                        {showFormulas && (
                            <div className="divide-y divide-border border-t border-border px-3 py-2">
                                {formulas.map((f) => (
                                    <div key={f.code} className="py-2 first:pt-1 last:pb-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-semibold text-text">{f.name}</span>
                                            {f.standard_ref && (
                                                <span className="font-mono text-[11px] text-primary">{f.standard_ref}</span>
                                            )}
                                        </div>
                                        <div className="mt-1 rounded bg-bg px-2.5 py-1.5 font-mono text-xs text-text">
                                            {f.expression}
                                        </div>
                                        {f.variables && (
                                            <p className="mt-1 text-muted">
                                                <strong className="text-text">Variables :</strong> {f.variables}
                                            </p>
                                        )}
                                        {f.validity_conditions && (
                                            <p className="mt-0.5 text-muted">
                                                <strong className="text-text">Validité :</strong> {f.validity_conditions}
                                            </p>
                                        )}
                                        {f.limits && (
                                            <p className="mt-0.5 text-warning">
                                                <strong>Limites :</strong> {f.limits}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Card>
    );
}

export default IssuePanel;
