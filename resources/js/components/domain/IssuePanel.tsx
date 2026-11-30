import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react';
import type { CalculationRun } from '@/types';
import { Badge, Card } from '@/components/ui/Primitives';

const statusConfig: Record<CalculationRun['status'], { label: string; tone: 'emerald' | 'amber' | 'rose' | 'slate' }> = {
    valid: { label: 'Conforme', tone: 'emerald' },
    valid_with_warnings: { label: 'Valide avec avertissements', tone: 'amber' },
    invalid: { label: 'Non conforme / Erreurs critiques', tone: 'rose' },
    incomplete: { label: 'Données manquantes', tone: 'slate' },
};

export default function IssuePanel({ run }: { run: CalculationRun | null }) {
    if (!run) {
        return (
            <Card className="border-dashed p-5 text-center text-xs text-slate-500">
                Aucun calcul exécuté pour ce module. Lancez le calcul pour générer un snapshot versionné et auditable.
            </Card>
        );
    }

    const st = statusConfig[run.status] ?? statusConfig.incomplete;

    return (
        <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                        Diagnostic & Traçabilité — v{run.version_number}
                    </span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                    Moteur v{run.engine_version} · {new Date(run.created_at).toLocaleString('fr-FR')}
                </span>
            </div>

            <div className="mt-4 space-y-3">
                {run.errors_json.length > 0 && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                            <AlertCircle className="h-4 w-4 text-rose-600" />
                            Erreurs critiques ({run.errors_json.length})
                        </div>
                        <ul className="mt-2 space-y-1.5 text-xs text-rose-800">
                            {run.errors_json.map((e, idx) => (
                                <li key={`${e.code}-${idx}`}>
                                    <span className="font-mono text-[11px] font-semibold">[{e.code}]</span> {e.message}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.missing_data_json.length > 0 && (
                    <div className="rounded-lg border border-slate-300 bg-slate-100 p-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                            <HelpCircle className="h-4 w-4 text-slate-600" />
                            Données manquantes ({run.missing_data_json.length})
                        </div>
                        <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                            {run.missing_data_json.map((m, idx) => (
                                <li key={`${m.code}-${idx}`}>
                                    <span className="font-mono text-[11px] font-semibold">[{m.code}]</span> {m.message}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.warnings_json.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                            <AlertTriangle className="h-4 w-4 text-amber-600" />
                            Avertissements ({run.warnings_json.length})
                        </div>
                        <ul className="mt-2 space-y-1.5 text-xs text-amber-800">
                            {run.warnings_json.map((w, idx) => (
                                <li key={`${w.code}-${idx}`}>
                                    <span className="font-mono text-[11px] font-semibold">[{w.code}]</span> {w.message}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.assumptions_json.length > 0 && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                            <Info className="h-4 w-4 text-sky-600" />
                            Hypothèses documentées ({run.assumptions_json.length})
                        </div>
                        <ul className="mt-2 space-y-1.5 text-xs text-sky-900/90">
                            {run.assumptions_json.map((a, idx) => (
                                <li key={`${a.code}-${idx}`}>
                                    <span className="font-mono text-[11px] font-semibold">[{a.code}]</span> {a.message}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {run.errors_json.length === 0 &&
                    run.warnings_json.length === 0 &&
                    run.missing_data_json.length === 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            Aucune erreur ni donnée manquante détectée pour cette version du calcul.
                        </div>
                    )}
            </div>
        </Card>
    );
}
