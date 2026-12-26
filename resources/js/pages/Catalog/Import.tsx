import React, { useRef } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Check, Download, Upload } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { AlertBanner, Badge, Button, Card } from '@/components/ui/Primitives';
import { formatNumber, type SemanticTone } from '@/lib/format';
import { routeUrl } from '@/lib/ziggy';

type CellValue = string | number | null;

interface ImportRow {
    type: 'update' | 'create' | 'error';
    sheet: string;
    line: number;
    label: string;
    changes: { key: string; label: string; from: CellValue; to: CellValue }[];
    errors: string[];
    warnings: string[];
}

interface Analysis {
    file_name: string;
    rows: ImportRow[];
    notices: string[];
    counts: { update: number; create: number; error: number; unchanged: number };
    fingerprint: string;
}

const TYPE_META: Record<ImportRow['type'], { label: string; tone: SemanticTone }> = {
    error: { label: 'Non importée', tone: 'danger' },
    update: { label: 'Modification', tone: 'info' },
    create: { label: 'Nouvel article', tone: 'success' },
};

const show = (key: string, value: CellValue) => {
    if (value === null || value === '') return 'vide';
    if (key === 'unit_price_usd') return `${formatNumber(Number(value), 2)} USD`;
    return typeof value === 'number' ? formatNumber(value, 4) : value;
};

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function ChangeList({ row }: { row: ImportRow }) {
    if (row.changes.length === 0) return null;
    return (
        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
            {row.changes.map((c) => (
                <div key={c.key} className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <dt className="text-muted">{c.label} :</dt>
                    <dd className="min-w-0 break-words text-text">
                        {row.type === 'update' && (
                            <>
                                <span className="text-muted">{show(c.key, c.from)}</span>
                                <ArrowRight className="mx-1 inline h-3 w-3 text-muted" aria-label="devient" />
                            </>
                        )}
                        <strong className="font-semibold">{show(c.key, c.to)}</strong>
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export default function CatalogImport({ analysis, canExport }: { analysis: Analysis | null; canExport: boolean }) {
    const input = useRef<HTMLInputElement>(null);
    const upload = useForm<{ file: File | null }>({ file: null });
    const confirm = useForm({});

    const send = (file: File | undefined) => {
        if (!file) return;
        upload.transform(() => ({ file }));
        upload.post(routeUrl('catalog.import.upload'), {
            forceFormData: true,
            // Permet de choisir à nouveau le même fichier après l'avoir corrigé.
            onFinish: () => {
                if (input.current) input.current.value = '';
            },
        });
    };

    const apply = () => {
        confirm.transform(() => ({ fingerprint: analysis?.fingerprint }));
        confirm.post(routeUrl('catalog.import.apply'));
    };

    const counts = analysis?.counts;
    const valid = counts ? counts.update + counts.create : 0;
    // Les lignes à corriger d'abord, puis les changements.
    const rows = analysis ? (['error', 'update', 'create'] as const).flatMap((t) => analysis.rows.filter((r) => r.type === t)) : [];

    return (
        <AppLayout
            title="Importer le catalogue depuis Excel"
            subtitle="Vous voyez toutes les différences avant d’enregistrer"
            actions={
                <Link href={routeUrl('catalog.index')}>
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Catalogue
                    </Button>
                </Link>
            }
        >
            <Head title="Importer le catalogue" />

            <Card className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm text-text">
                        {analysis ? (
                            <p>
                                Fichier : <strong className="break-all">{analysis.file_name}</strong>
                            </p>
                        ) : (
                            <ol className="list-decimal space-y-1 pl-5">
                                <li>Exportez le catalogue, puis modifiez-le dans Excel sans toucher à la colonne « N° ».</li>
                                <li>Pour ajouter un article, remplissez une nouvelle ligne en laissant « N° » vide.</li>
                                <li>Une cellule vide n’efface rien, et une ligne supprimée ne supprime pas l’article.</li>
                            </ol>
                        )}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                        {!analysis && canExport && (
                            <a href={routeUrl('catalog.export')}>
                                <Button variant="secondary" tabIndex={-1}>
                                    <Download className="h-4 w-4" aria-hidden="true" />
                                    Exporter Excel
                                </Button>
                            </a>
                        )}
                        <Button
                            variant={analysis ? 'secondary' : 'primary'}
                            loading={upload.processing}
                            onClick={() => input.current?.click()}
                        >
                            <Upload className="h-4 w-4" aria-hidden="true" />
                            {analysis ? 'Choisir un autre fichier' : 'Choisir le fichier Excel'}
                        </Button>
                        <input
                            ref={input}
                            type="file"
                            accept=".xlsx"
                            aria-label="Fichier Excel du catalogue"
                            className="sr-only"
                            tabIndex={-1}
                            onChange={(e) => send(e.target.files?.[0])}
                        />
                    </div>
                </div>
                {upload.errors.file && (
                    <p className="mt-3 text-sm text-danger" role="alert">
                        {upload.errors.file}
                    </p>
                )}
            </Card>

            {analysis && counts && (
                <>
                    {analysis.notices.length > 0 && (
                        <div className="mt-5">
                            <AlertBanner tone="info" title="Parties du fichier ignorées">
                                <ul className="list-disc pl-4">
                                    {analysis.notices.map((n) => (
                                        <li key={n}>{n}</li>
                                    ))}
                                </ul>
                            </AlertBanner>
                        </div>
                    )}

                    <Card className="mt-5">
                        <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="font-heading text-base font-bold text-text">
                                    {valid === 0 && counts.error === 0
                                        ? 'Aucune différence avec le catalogue'
                                        : `${plural(counts.update, 'article modifié', 'articles modifiés')}, ${plural(counts.create, 'nouveau', 'nouveaux')}, ${plural(counts.error, 'ligne à corriger', 'lignes à corriger')}`}
                                </h2>
                                <p className="mt-0.5 text-xs text-muted">
                                    {plural(counts.unchanged, 'article sans changement', 'articles sans changement')}.
                                    {counts.error > 0 && ' Les lignes à corriger ne seront pas importées : corrigez-les dans Excel, puis choisissez à nouveau le fichier.'}
                                </p>
                            </div>
                            {valid > 0 && (
                                <Button className="shrink-0" loading={confirm.processing} onClick={apply}>
                                    <Check className="h-4 w-4" aria-hidden="true" />
                                    Enregistrer {plural(valid, 'article', 'articles')}
                                </Button>
                            )}
                        </div>

                        <ul className="divide-y divide-border">
                            {rows.map((row) => (
                                <li key={`${row.sheet}-${row.line}`} className="px-5 py-3.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge tone={TYPE_META[row.type].tone}>{TYPE_META[row.type].label}</Badge>
                                        <span className="text-sm font-medium text-text">{row.label}</span>
                                        <span className="text-xs text-muted">
                                            {row.sheet}, ligne {row.line}
                                        </span>
                                    </div>
                                    {row.errors.map((e) => (
                                        <p key={e} className="mt-1.5 text-xs text-danger">
                                            {e}
                                        </p>
                                    ))}
                                    {row.warnings.map((w) => (
                                        <p key={w} className="mt-1.5 text-xs text-warning">
                                            À vérifier : {w}
                                        </p>
                                    ))}
                                    <ChangeList row={row} />
                                </li>
                            ))}
                        </ul>
                    </Card>
                </>
            )}
        </AppLayout>
    );
}
