import React from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Download, FileSpreadsheet, FileText, Sparkles } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import {
    AlertBanner,
    Badge,
    Button,
    Card,
    CheckboxField,
    EmptyState,
    Pagination,
    SelectField,
} from '@/components/ui/Primitives';
import { REPORT_TYPE_LABELS, formatDateTime, formatNumber } from '@/lib/format';
import type { Paginated, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface ReportRow {
    id: number;
    report_type: string;
    file_size_bytes: number;
    engine_version: string;
    included_sections_json: string[];
    project?: { id: number; reference: string; name: string };
    building?: { id: number; code: string; name: string } | null;
    generator?: { id: number; name: string } | null;
    created_at: string;
}

const ALL_SECTIONS = [
    { id: 'energy', label: 'Bilan énergétique & catégories' },
    { id: 'solar', label: 'Dimensionnement PV, Batteries & Régulateur MPPT/PWM' },
    { id: 'compatibility', label: 'Compatibilité Strings / Onduleur / BMS' },
    { id: 'simulation', label: 'Simulation énergétique horaire' },
    { id: 'electrical', label: 'Notes de calcul électriques IEC' },
    { id: 'diagrams', label: 'Schémas électriques & Plans' },
    { id: 'quotation', label: 'Nomenclature & Devis USD/CDF' },
    { id: 'warnings', label: 'Formules, Hypothèses, Limites & Avertissements' },
];

export default function ReportsIndex({
    reports,
    projects,
    quotations,
}: {
    reports: Paginated<ReportRow>;
    projects: Array<{ id: number; reference: string; name: string; buildings: Array<{ id: number; code: string; name: string }> }>;
    quotations: Array<{ id: number; project_id: number; reference: string; title: string }>;
}) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const canGenerate = hasPermission(perms, 'studies.run');
    const canExport = hasPermission(perms, 'reports.export');

    const form = useForm({
        project_id: projects[0]?.id ? String(projects[0].id) : '',
        building_id: '',
        quotation_id: '',
        report_type: 'full_study',
        sections: ALL_SECTIONS.map((s) => s.id),
    });

    const selectedProject = projects.find((p) => String(p.id) === form.data.project_id);
    const projectQuotes = quotations.filter((q) => String(q.project_id) === form.data.project_id);

    const toggleSection = (id: string) => {
        const exists = form.data.sections.includes(id);
        form.setData(
            'sections',
            exists ? form.data.sections.filter((s) => s !== id) : [...form.data.sections, id]
        );
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('reports.generate'));
    };

    return (
        <AppLayout
            title="Rapports PDF & Exports techniques"
            subtitle="Générez des dossiers d'ingénierie PDF complets (formules, hypothèses, schémas, devis) et exports Excel multi-feuilles"
        >
            <Head title="Rapports PDF" />

            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="p-5" accentTop>
                    <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-text">
                        <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                        Composer un dossier d&apos;ingénierie
                    </h2>

                    {!canGenerate && (
                        <AlertBanner tone="info" className="mt-4">
                            Votre rôle permet uniquement de consulter et télécharger les rapports existants.
                        </AlertBanner>
                    )}

                    <form onSubmit={submit} className="mt-4 space-y-4">
                        <SelectField
                            label="Projet"
                            required
                            value={form.data.project_id}
                            onChange={(e) =>
                                form.setData({ ...form.data, project_id: e.target.value, building_id: '', quotation_id: '' })
                            }
                            error={form.errors.project_id}
                        >
                            {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.reference} — {p.name}
                                </option>
                            ))}
                        </SelectField>

                        <SelectField
                            label="Périmètre bâtiment"
                            value={form.data.building_id}
                            onChange={(e) => form.setData('building_id', e.target.value)}
                            error={form.errors.building_id}
                        >
                            <option value="">Tous les bâtiments du projet</option>
                            {selectedProject?.buildings.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.code} — {b.name}
                                </option>
                            ))}
                        </SelectField>

                        <SelectField
                            label="Devis à inclure (optionnel)"
                            value={form.data.quotation_id}
                            onChange={(e) => form.setData('quotation_id', e.target.value)}
                        >
                            <option value="">Dernier devis du projet</option>
                            {projectQuotes.map((q) => (
                                <option key={q.id} value={q.id}>
                                    {q.reference} — {q.title}
                                </option>
                            ))}
                        </SelectField>

                        <SelectField
                            label="Type de dossier"
                            value={form.data.report_type}
                            onChange={(e) => form.setData('report_type', e.target.value)}
                        >
                            <option value="full_study">Étude complète (Ingénierie + Devis)</option>
                            <option value="energy_audit">Audit & Bilan énergétique</option>
                            <option value="electrical_note">Note de calcul électrique IEC</option>
                            <option value="quotation_only">Dossier Devis & Nomenclature</option>
                        </SelectField>

                        <div>
                            <div className="mb-2 text-xs font-medium text-text">Sections incluses</div>
                            <div className="space-y-1.5">
                                {ALL_SECTIONS.map((s) => (
                                    <CheckboxField
                                        key={s.id}
                                        label={s.label}
                                        checked={form.data.sections.includes(s.id)}
                                        onChange={() => toggleSection(s.id)}
                                    />
                                ))}
                            </div>
                        </div>

                        {canGenerate && (
                            <Button type="submit" variant="accent" loading={form.processing} className="w-full">
                                <FileText className="h-4 w-4" />
                                Générer le rapport PDF
                            </Button>
                        )}

                        {canExport && selectedProject && (
                            <a
                                href={routeUrl('projects.export.excel', selectedProject.id)}
                                className="block"
                            >
                                <Button type="button" variant="secondary" className="w-full">
                                    <FileSpreadsheet className="h-4 w-4" />
                                    Exporter {selectedProject.reference} en Excel (.xls)
                                </Button>
                            </a>
                        )}
                    </form>
                </Card>

                <Card className="overflow-hidden lg:col-span-2">
                    <div className="border-b border-border px-5 py-4 font-heading text-sm font-semibold text-text">
                        Rapports archivés ({reports.total})
                    </div>
                    <div className="divide-y divide-border">
                        {reports.data.length === 0 ? (
                            <div className="p-6">
                                <EmptyState
                                    icon={FileText}
                                    title="Aucun rapport PDF généré"
                                    description="Composez un dossier technique à gauche pour archiver et télécharger un rapport PDF horodaté."
                                />
                            </div>
                        ) : (
                            reports.data.map((r) => (
                                <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-surface-raised/50">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-xs font-semibold text-primary">
                                                {r.project?.reference ?? '—'}
                                            </span>
                                            <span className="truncate text-sm font-medium text-text">{r.project?.name}</span>
                                            <Badge tone="info">
                                                {REPORT_TYPE_LABELS[r.report_type] ?? r.report_type}
                                            </Badge>
                                        </div>
                                        <div className="mt-1 text-xs text-muted">
                                            {r.building ? `Bâtiment ${r.building.code}` : 'Projet complet'} ·{' '}
                                            <span className="font-mono tabular-nums">{formatNumber(r.file_size_bytes / 1024, 1)} Ko</span> ·{' '}
                                            <span className="font-mono">Engine v{r.engine_version}</span> ·{' '}
                                            {formatDateTime(r.created_at)}
                                        </div>
                                    </div>
                                    {canExport && (
                                        <a href={routeUrl('reports.download', r.id)}>
                                            <Button variant="secondary" size="sm">
                                                <Download className="h-3.5 w-3.5" />
                                                Télécharger PDF
                                            </Button>
                                        </a>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                    {reports.last_page > 1 && (
                        <div className="px-5 pb-4">
                            <Pagination paginated={reports} />
                        </div>
                    )}
                </Card>
            </div>
        </AppLayout>
    );
}
