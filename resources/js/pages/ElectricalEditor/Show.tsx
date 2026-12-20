import React, { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft, Copy, History, Sparkles } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, ConfirmDialog } from '@/components/ui/Primitives';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import ElectricalEditor, { type SavePayload } from '@/modules/electrical-editor/components/ElectricalEditor';
import { normalizeDocument } from '@/modules/electrical-editor/core/engine';
import type { DiagramDocument, StudyCheckContext } from '@/modules/electrical-editor/core/types';
import type { Building, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { DIAGRAM_TYPE_LABELS } from '@/lib/format';

interface DiagramVersionRow {
    id: number;
    version_number: number;
    change_note: string | null;
    created_at: string;
}

interface DiagramPageProps {
    project: Project;
    building: Building;
    diagram: {
        id: number;
        title: string;
        diagram_type: string;
        standard_code: string;
        current_version_number: number;
    };
    activeVersion: {
        id: number;
        version_number: number;
        document_json: Partial<DiagramDocument>;
    };
    versions: DiagramVersionRow[];
    studyContext?: StudyCheckContext | null;
}

export default function ElectricalEditorShow({
    project,
    building,
    diagram,
    activeVersion,
    versions,
    studyContext = null,
}: DiagramPageProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const canEdit = hasPermission(auth.user?.permissions, 'diagrams.edit');
    const [saving, setSaving] = useState(false);
    const [autoGenConfirm, setAutoGenConfirm] = useState(false);

    const initialDoc = useMemo(
        () => normalizeDocument(activeVersion.document_json ?? {}, diagram.title),
        [activeVersion.id, diagram.title]
    );

    const handleSave = (payload: SavePayload) => {
        setSaving(true);
        router.post(
            routeUrl('projects.buildings.diagrams.versions.store', [project.id, building.id, diagram.id]),
            {
                schema_version: payload.document_json.schemaVersion,
                document_json: payload.document_json as unknown as Record<string, unknown>,
                netlist_json: payload.netlist_json as unknown as Record<string, unknown>,
                bom_extract_json: payload.bom_extract_json as unknown as Array<Record<string, unknown>>,
                svg_snapshot: payload.svg_snapshot,
                change_note: payload.change_note,
            } as unknown as Record<string, never>,
            {
                onFinish: () => setSaving(false),
            }
        );
    };

    const switchVersion = (verNum: string) => {
        router.get(
            routeUrl('projects.buildings.diagrams.show', [project.id, building.id, diagram.id]),
            { version: verNum }
        );
    };

    const handleAutoGenerate = () => {
        setAutoGenConfirm(false);
        router.post(
            routeUrl('projects.buildings.diagrams.auto-generate', [project.id, building.id, diagram.id])
        );
    };

    const handleDuplicate = () => {
        router.post(routeUrl('projects.buildings.diagrams.duplicate', [project.id, building.id, diagram.id]));
    };

    return (
        <AppLayout
            title={diagram.title}
            subtitle={`${project.reference} · ${building.code} — ${DIAGRAM_TYPE_LABELS[diagram.diagram_type] ?? diagram.diagram_type}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded border border-border-strong bg-surface px-2.5 py-1 text-xs">
                        <History className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        <select
                            aria-label="Version du schéma"
                            value={String(activeVersion.version_number)}
                            onChange={(e) => switchVersion(e.target.value)}
                            className="bg-transparent font-mono text-xs text-text focus:outline-none"
                        >
                            {versions.map((v) => (
                                <option key={v.id} value={v.version_number}>
                                    v{v.version_number} — {v.change_note ?? 'Révision'}
                                </option>
                            ))}
                        </select>
                    </div>
                    {canEdit && (
                        <>
                            <Button variant="accent" size="sm" onClick={() => setAutoGenConfirm(true)}>
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Auto-générer unifilaire
                            </Button>
                            <Button variant="secondary" size="sm" onClick={handleDuplicate}>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Dupliquer
                            </Button>
                        </>
                    )}
                    <Badge tone="info">{DIAGRAM_TYPE_LABELS[diagram.diagram_type] ?? diagram.diagram_type}</Badge>
                    <Link href={routeUrl('projects.buildings.diagrams.index', [project.id, building.id])}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Liste schémas
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`${diagram.title} — Éditeur CAO`} />

            <ProjectContextBar project={project} building={building} activeStep="diagrams" />

            <ElectricalEditor
                key={activeVersion.id}
                initialDocument={initialDoc}
                canEdit={canEdit}
                saving={saving}
                studyContext={studyContext}
                pdfExportUrl={`${routeUrl('projects.buildings.diagrams.export.pdf', [project.id, building.id, diagram.id])}?version=${activeVersion.version_number}`}
                underlayUploadUrl={routeUrl('projects.buildings.diagrams.underlay.store', [project.id, building.id, diagram.id])}
                onSave={handleSave}
            />

            <ConfirmDialog
                open={autoGenConfirm}
                onClose={() => setAutoGenConfirm(false)}
                onConfirm={handleAutoGenerate}
                tone="warning"
                title="Auto-générer le schéma unifilaire IEC"
                message="Génère une nouvelle révision du schéma unifilaire à partir des dernières études PV, Batteries, Compatibilité et Circuits IEC du bâtiment. Les versions précédentes restent archivées."
                confirmLabel="Générer nouvelle version"
            />
        </AppLayout>
    );
}
