import React from 'react';
import { Head, useForm } from '@inertiajs/react';
import { Download, FileText, Sparkles } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, SelectField } from '@/components/ui/Primitives';
import type { Paginated } from '@/types';
import { routeUrl } from '@/lib/ziggy';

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
    { id: 'energy', label: 'Bilan énergétique' },
    { id: 'solar', label: 'Dimensionnement PV & Batteries' },
    { id: 'compatibility', label: 'Compatibilité Strings / Onduleur / BMS' },
    { id: 'simulation', label: 'Simulation énergétique horaire' },
    { id: 'electrical', label: 'Notes de calcul électriques IEC' },
    { id: 'diagrams', label: 'Schémas électriques & Plans' },
    { id: 'quotation', label: 'Nomenclature & Devis USD/CDF' },
    { id: 'warnings', label: 'Erreurs, Avertissements & Hypothèses' },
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
            title="Rapports PDF d'ingénierie"
            subtitle="Générez des dossiers techniques complets intégrant calculs, schémas vectoriels, devis et avertissements IEC"
        >
            <Head title="Rapports PDF" />

            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="p-5">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        Composer un rapport PDF
                    </h2>
                    <form onSubmit={submit} className="mt-4 space-y-4">
                        <SelectField
                            label="Projet"
                            required
                            value={form.data.project_id}
                            onChange={(e) =>
                                form.setData({ ...form.data, project_id: e.target.value, building_id: '', quotation_id: '' })
                            }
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
                            <div className="mb-2 text-xs font-medium text-slate-700">Sections incluses</div>
                            <div className="space-y-1.5">
                                {ALL_SECTIONS.map((s) => (
                                    <label key={s.id} className="flex items-center gap-2 text-xs text-slate-700">
                                        <input
                                            type="checkbox"
                                            checked={form.data.sections.includes(s.id)}
                                            onChange={() => toggleSection(s.id)}
                                            className="rounded border-slate-300 text-amber-600"
                                        />
                                        {s.label}
                                    </label>
                                ))}
                            </div>
                        </div>

                        <Button type="submit" variant="accent" disabled={form.processing} className="w-full">
                            <FileText className="h-4 w-4" />
                            {form.processing ? 'Génération PDF...' : 'Générer le rapport PDF'}
                        </Button>
                    </form>
                </Card>

                <Card className="overflow-hidden lg:col-span-2">
                    <div className="border-b border-slate-200 px-5 py-4 text-sm font-semibold text-slate-900">
                        Rapports archivés ({reports.total})
                    </div>
                    <div className="divide-y divide-slate-100">
                        {reports.data.length === 0 ? (
                            <div className="px-5 py-12 text-center text-sm text-slate-500">
                                Aucun rapport PDF généré pour le moment.
                            </div>
                        ) : (
                            reports.data.map((r) => (
                                <div key={r.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs font-semibold text-amber-700">
                                                {r.project?.reference}
                                            </span>
                                            <span className="text-sm font-medium text-slate-900">{r.project?.name}</span>
                                            <Badge tone="blue">{r.report_type}</Badge>
                                        </div>
                                        <div className="mt-1 text-xs text-slate-500">
                                            {r.building ? `Bâtiment ${r.building.code}` : 'Projet complet'} ·{' '}
                                            {(r.file_size_bytes / 1024).toFixed(1)} Ko · Engine v{r.engine_version} ·{' '}
                                            {new Date(r.created_at).toLocaleString('fr-FR')}
                                        </div>
                                    </div>
                                    <a href={routeUrl('reports.download', r.id)}>
                                        <Button variant="secondary" size="sm">
                                            <Download className="h-3.5 w-3.5" />
                                            Télécharger PDF
                                        </Button>
                                    </a>
                                </div>
                            ))
                        )}
                    </div>
                </Card>
            </div>
        </AppLayout>
    );
}
