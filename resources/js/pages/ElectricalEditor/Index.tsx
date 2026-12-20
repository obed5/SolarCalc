import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Copy, DraftingCompass, Plus, Trash2 } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    EmptyState,
    InputField,
    Modal,
    SelectField,
} from '@/components/ui/Primitives';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import type { Building, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { DIAGRAM_TYPE_LABELS, formatDateTime } from '@/lib/format';

interface DiagramSummary {
    id: number;
    uuid: string;
    title: string;
    diagram_type: string;
    standard_code: string;
    current_version_number: number;
    versions_count: number;
    updated_at: string;
}

export default function ElectricalEditorIndex({
    project,
    building,
    diagrams,
}: {
    project: Project;
    building: Building;
    diagrams: DiagramSummary[];
}) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const [modalOpen, setModalOpen] = useState(false);
    const [confirmTarget, setConfirmTarget] = useState<DiagramSummary | null>(null);

    const form = useForm({
        title: '',
        diagram_type: 'pv_schematic',
        standard_code: 'IEC',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('projects.buildings.diagrams.store', [project.id, building.id]), {
            onSuccess: () => {
                setModalOpen(false);
                form.reset();
            },
        });
    };

    const confirmArchive = () => {
        if (!confirmTarget) return;
        router.delete(routeUrl('projects.buildings.diagrams.destroy', [project.id, building.id, confirmTarget.id]), {
            onFinish: () => setConfirmTarget(null),
        });
    };

    const duplicate = (d: DiagramSummary) => {
        router.post(routeUrl('projects.buildings.diagrams.duplicate', [project.id, building.id, d.id]));
    };

    return (
        <AppLayout
            title={`Schémas électriques & plans — ${building.code}`}
            subtitle={`${project.reference} · ${building.name}`}
            actions={
                hasPermission(perms, 'diagrams.edit') && (
                    <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Nouveau schéma / plan
                    </Button>
                )
            }
        >
            <Head title={`Schémas — ${building.code}`} />

            <ProjectContextBar project={project} building={building} activeStep="diagrams" />

            {diagrams.length === 0 ? (
                <EmptyState
                    icon={DraftingCompass}
                    title="Aucun schéma ou plan créé pour ce bâtiment"
                    description="Créez un schéma photovoltaïque, DC, AC mono/tri, tableau, commande, mise à la terre ou un plan d'implantation."
                    action={
                        hasPermission(perms, 'diagrams.edit') && (
                            <Button size="sm" onClick={() => setModalOpen(true)}>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Créer un schéma
                            </Button>
                        )
                    }
                />
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {diagrams.map((d) => (
                        <Card key={d.id} accentTop className="flex flex-col justify-between p-5">
                            <div>
                                <div className="flex items-start justify-between gap-2">
                                    <Badge tone="info">{DIAGRAM_TYPE_LABELS[d.diagram_type] ?? d.diagram_type}</Badge>
                                    <span className="rounded bg-surface-raised px-2 py-0.5 font-mono text-xs text-muted">
                                        v{d.current_version_number} · {d.standard_code}
                                    </span>
                                </div>
                                <h3 className="mt-3 font-heading text-sm font-bold text-text">{d.title}</h3>
                                <p className="mt-1 text-xs text-muted tabular-nums">
                                    {d.versions_count} révision(s) · Mis à jour le {formatDateTime(d.updated_at)}
                                </p>
                            </div>
                            <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                                <Link
                                    href={routeUrl('projects.buildings.diagrams.show', [project.id, building.id, d.id])}
                                    className="text-xs font-semibold text-primary hover:underline"
                                >
                                    Ouvrir l&apos;éditeur →
                                </Link>
                                {hasPermission(perms, 'diagrams.edit') && (
                                    <div className="flex items-center gap-1">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => duplicate(d)}
                                            aria-label={`Dupliquer ${d.title}`}
                                            title="Dupliquer"
                                        >
                                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setConfirmTarget(d)}
                                            aria-label={`Archiver ${d.title}`}
                                            title="Archiver"
                                            className="text-danger hover:bg-danger-soft hover:text-danger"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nouveau schéma électrique ou plan">
                <form onSubmit={submit} className="space-y-4">
                    <InputField
                        label="Titre du schéma / plan"
                        required
                        value={form.data.title}
                        onChange={(e) => form.setData('title', e.target.value)}
                        error={form.errors.title}
                        placeholder="Ex. Schéma unifilaire PV + TGBT"
                    />
                    <SelectField
                        label="Famille de schéma"
                        required
                        value={form.data.diagram_type}
                        onChange={(e) => form.setData('diagram_type', e.target.value)}
                        error={form.errors.diagram_type}
                    >
                        {Object.entries(DIAGRAM_TYPE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                                {label}
                            </option>
                        ))}
                    </SelectField>
                    <InputField
                        label="Référentiel graphique"
                        value={form.data.standard_code}
                        onChange={(e) => form.setData('standard_code', e.target.value)}
                        error={form.errors.standard_code}
                        placeholder="IEC 60617"
                    />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Créer et ouvrir
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={confirmTarget !== null}
                onClose={() => setConfirmTarget(null)}
                onConfirm={confirmArchive}
                title="Archiver le schéma"
                message={confirmTarget ? `Confirmez-vous l'archivage de « ${confirmTarget.title} » ?` : ''}
                confirmLabel="Archiver"
            />
        </AppLayout>
    );
}
