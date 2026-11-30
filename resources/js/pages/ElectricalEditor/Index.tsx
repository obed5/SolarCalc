import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, DraftingCompass, Plus, Trash2 } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, InputField, Modal, SelectField } from '@/components/ui/Primitives';
import type { Building, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import type { DiagramMode } from '@/modules/electrical-editor/core/types';

interface DiagramSummary {
    id: number;
    uuid: string;
    title: string;
    diagram_type: DiagramMode;
    standard_code: string;
    current_version_number: number;
    versions_count: number;
    updated_at: string;
}

const modeLabels: Record<DiagramMode, string> = {
    single_line: 'Schéma unifilaire',
    multi_line: 'Schéma multifilaire',
    pv_schematic: 'Schéma Photovoltaïque DC/AC',
    control_circuit: 'Circuit de commande / Moteurs',
    architectural_plan: 'Plan architectural & implantation',
};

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

    const form = useForm({
        title: '',
        diagram_type: 'single_line' as DiagramMode,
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

    const remove = (id: number, title: string) => {
        if (!window.confirm(`Archiver le schéma « ${title} » ?`)) return;
        router.delete(routeUrl('projects.buildings.diagrams.destroy', [project.id, building.id, id]));
    };

    return (
        <AppLayout
            title={`Schémas & Plans — ${building.code}`}
            subtitle={`${building.name} · Conception unifilaire, multifilaire, PV, commande & plans architecturaux`}
            actions={
                <div className="flex items-center gap-2">
                    <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Bâtiment
                        </Button>
                    </Link>
                    {hasPermission(perms, 'diagrams.edit') && (
                        <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
                            <Plus className="h-4 w-4" />
                            Nouveau schéma / plan
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={`Schémas — ${building.code}`} />

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {diagrams.length === 0 ? (
                    <Card className="col-span-full p-12 text-center text-sm text-slate-500">
                        <DraftingCompass className="mx-auto mb-2 h-9 w-9 text-slate-300" />
                        Aucun schéma ni plan architectural enregistré pour ce bâtiment. Créez votre premier plan vectoriel.
                    </Card>
                ) : (
                    diagrams.map((d) => (
                        <Card key={d.id} className="flex flex-col justify-between p-5 transition hover:border-amber-300">
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <Badge tone={d.diagram_type === 'architectural_plan' ? 'emerald' : 'blue'}>
                                        {modeLabels[d.diagram_type]}
                                    </Badge>
                                    <span className="font-mono text-xs text-slate-500">v{d.current_version_number}</span>
                                </div>
                                <h3 className="mt-2.5 text-base font-semibold text-slate-900">{d.title}</h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    Norme {d.standard_code} · {d.versions_count} révision(s)
                                </p>
                            </div>
                            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                                <Link href={routeUrl('projects.buildings.diagrams.show', [project.id, building.id, d.id])}>
                                    <Button variant="primary" size="sm">
                                        Ouvrir l&apos;éditeur
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Button>
                                </Link>
                                {hasPermission(perms, 'diagrams.edit') && (
                                    <Button variant="ghost" size="sm" onClick={() => remove(d.id, d.title)} className="text-rose-600">
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                )}
                            </div>
                        </Card>
                    ))
                )}
            </div>

            <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nouveau schéma électrique ou plan architectural">
                <form onSubmit={submit} className="space-y-4">
                    <InputField
                        label="Titre du plan"
                        required
                        value={form.data.title}
                        onChange={(e) => form.setData('title', e.target.value)}
                        error={form.errors.title}
                        placeholder="Ex. Schéma unifilaire TGBT + Centrale PV"
                    />
                    <SelectField
                        label="Type de conception"
                        value={form.data.diagram_type}
                        onChange={(e) => form.setData('diagram_type', e.target.value as DiagramMode)}
                    >
                        <option value="single_line">Schéma unifilaire</option>
                        <option value="multi_line">Schéma multifilaire</option>
                        <option value="pv_schematic">Schéma Photovoltaïque DC / AC</option>
                        <option value="control_circuit">Circuit de commande & Moteurs</option>
                        <option value="architectural_plan">Plan architectural (murs, pièces, appareillages)</option>
                    </SelectField>
                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Créer et ouvrir
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
