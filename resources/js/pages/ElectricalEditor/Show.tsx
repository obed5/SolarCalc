import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft, History, Sparkles } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button } from '@/components/ui/Primitives';
import ElectricalEditor, { type SavePayload } from '@/modules/electrical-editor/components/ElectricalEditor';
import { normalizeDocument } from '@/modules/electrical-editor/core/engine';
import type { DiagramDocument, DiagramMode } from '@/modules/electrical-editor/core/types';
import type { Building, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface DiagramShowProps {
    project: Project;
    building: Building;
    diagram: {
        id: number;
        title: string;
        diagram_type: DiagramMode;
        current_version_number: number;
    };
    activeVersion: {
        id: number;
        version_number: number;
        document_json: Partial<DiagramDocument>;
        change_note: string | null;
    };
    versions: Array<{
        id: number;
        version_number: number;
        change_note: string | null;
        created_at: string;
    }>;
}

export default function ElectricalEditorShow({
    project,
    building,
    diagram,
    activeVersion,
    versions,
}: DiagramShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const canEdit = hasPermission(auth.user?.permissions, 'diagrams.edit');
    const [saving, setSaving] = useState(false);

    const initialDoc = normalizeDocument(activeVersion.document_json, diagram.title);

    const handleSave = (payload: SavePayload) => {
        setSaving(true);
        router.post(
            routeUrl('projects.buildings.diagrams.versions.store', [project.id, building.id, diagram.id]),
            {
                title: diagram.title,
                schema_version: '1.0',
                document_json: payload.document_json as unknown as Record<string, unknown>,
                netlist_json: payload.netlist_json as unknown as Record<string, unknown>,
                bom_extract_json: payload.bom_extract_json as unknown as Record<string, unknown>[],
                svg_snapshot: payload.svg_snapshot,
                change_note: payload.change_note,
            } as unknown as Record<string, never>,
            { onFinish: () => setSaving(false) }
        );
    };

    const switchVersion = (verNum: number) => {
        router.get(
            routeUrl('projects.buildings.diagrams.show', [project.id, building.id, diagram.id]),
            { version: verNum }
        );
    };

    const pdfUrl = `${routeUrl('projects.buildings.diagrams.export.pdf', [project.id, building.id, diagram.id])}?version=${activeVersion.version_number}`;
    const underlayUploadUrl = routeUrl('projects.buildings.diagrams.underlay.store', [project.id, building.id, diagram.id]);

    return (
        <AppLayout
            title={`${diagram.title}`}
            subtitle={`${building.code} (${building.name}) · Révision v${activeVersion.version_number}`}
            actions={
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs">
                        <History className="h-3.5 w-3.5 text-slate-400" />
                        <select
                            value={activeVersion.version_number}
                            onChange={(e) => switchVersion(Number(e.target.value))}
                            className="bg-transparent font-mono text-xs font-medium text-slate-800 focus:outline-none"
                        >
                            {versions.map((v) => (
                                <option key={v.id} value={v.version_number}>
                                    v{v.version_number} — {v.change_note ?? 'Révision'}
                                </option>
                            ))}
                        </select>
                    </div>
                    {canEdit && (
                        <Button
                            variant="accent"
                            size="sm"
                            onClick={() => {
                                if (!window.confirm('Générer une nouvelle version du schéma unifilaire depuis les études PV, Batteries et Circuits du bâtiment ? (Les versions précédentes restent sauvegardées.)')) {
                                    return;
                                }
                                router.post(routeUrl('projects.buildings.diagrams.auto-generate', [project.id, building.id, diagram.id]));
                            }}
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            Auto-générer unifilaire
                        </Button>
                    )}
                    <Badge tone="blue">{diagram.diagram_type}</Badge>
                    <Link href={routeUrl('projects.buildings.diagrams.index', [project.id, building.id])}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Liste schémas
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`${diagram.title} (v${activeVersion.version_number})`} />

            <ElectricalEditor
                key={`ver-${activeVersion.id}`}
                initialDocument={initialDoc}
                canEdit={canEdit}
                saving={saving}
                pdfExportUrl={pdfUrl}
                underlayUploadUrl={underlayUploadUrl}
                onSave={handleSave}
            />
        </AppLayout>
    );
}
