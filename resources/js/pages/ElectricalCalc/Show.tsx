import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Cable, Calculator, Pencil, Plus, Scale, ShieldCheck, Trash2 } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { earthingDescription } from '@/lib/glossary';
import IssuePanel from '@/components/domain/IssuePanel';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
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
import { PHASE_TYPE_LABELS, formatNumber, formatUnit } from '@/lib/format';
import type { Building, CalculationRun, ElectricalCircuit, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface ElectricalShowProps {
    project: Project;
    building: Building;
    circuits: ElectricalCircuit[];
    currentRun: CalculationRun | null;
}

const CIRCUIT_TYPE_LABELS: Record<string, string> = {
    lighting: 'Éclairage',
    socket: 'Prises',
    motor: 'Moteur',
    hvac: 'Climatisation / HVAC',
    pv_dc: 'String PV (DC)',
    battery_dc: 'Liaison Batterie (DC)',
    inverter_ac: 'Sortie Onduleur (AC)',
    feeder: 'Colonne / Feeder',
    control: 'Commande',
};

export default function ElectricalCalcShow({ project, building, circuits, currentRun }: ElectricalShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [modalOpen, setModalOpen] = useState(false);
    const [editingCircuit, setEditingCircuit] = useState<ElectricalCircuit | null>(null);
    const [deletingCircuit, setDeletingCircuit] = useState<ElectricalCircuit | null>(null);

    const runForm = useForm({
        upstream_icc_ka: '6',
        soil_resistivity_ohm_m: '120',
        rod_length_m: '2',
        rod_count: '2',
        rcd_sensitivity_ma: '30',
    });

    const circuitForm = useForm({
        code: '',
        name: '',
        circuit_type: 'socket',
        phase_assignment: 'L1' as ElectricalCircuit['phase_assignment'],
        voltage_v: '230',
        power_w: '2500',
        power_factor: '0.90',
        length_m: '25',
        conductor_material: 'Cu' as 'Cu' | 'Al',
        insulation_type: 'XLPE' as 'PVC' | 'XLPE',
        installation_method: 'C' as ElectricalCircuit['installation_method'],
        ambient_temp_c: '35',
        grouping_circuits_count: '2',
    });

    const openCreateCircuit = () => {
        setEditingCircuit(null);
        circuitForm.reset();
        circuitForm.clearErrors();
        setModalOpen(true);
    };

    const openEditCircuit = (c: ElectricalCircuit) => {
        setEditingCircuit(c);
        circuitForm.setData({
            code: c.code,
            name: c.name,
            circuit_type: c.circuit_type,
            phase_assignment: c.phase_assignment,
            voltage_v: String(c.voltage_v),
            power_w: String(c.power_w),
            power_factor: String(c.power_factor),
            length_m: String(c.length_m),
            conductor_material: c.conductor_material,
            insulation_type: c.insulation_type,
            installation_method: c.installation_method,
            ambient_temp_c: String(c.ambient_temp_c),
            grouping_circuits_count: String(c.grouping_circuits_count),
        });
        circuitForm.clearErrors();
        setModalOpen(true);
    };

    const submitCircuit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingCircuit) {
            circuitForm.put(routeUrl('projects.buildings.electrical.circuits.update', [project.id, building.id, editingCircuit.id]), {
                onSuccess: () => {
                    setModalOpen(false);
                    setEditingCircuit(null);
                },
            });
        } else {
            circuitForm.post(routeUrl('projects.buildings.electrical.circuits.store', [project.id, building.id]), {
                onSuccess: () => {
                    setModalOpen(false);
                    circuitForm.reset();
                },
            });
        }
    };

    const runCalc = (e: React.FormEvent) => {
        e.preventDefault();
        runForm.post(routeUrl('projects.buildings.electrical.run', [project.id, building.id]));
    };

    const confirmDeleteCircuit = () => {
        if (!deletingCircuit) return;
        router.delete(routeUrl('projects.buildings.electrical.circuits.destroy', [project.id, building.id, deletingCircuit.id]), {
            onFinish: () => setDeletingCircuit(null),
        });
    };

    const out = (currentRun?.outputs_json ?? {}) as Record<string, unknown>;
    const calcCircuits = (Array.isArray(out.circuits) ? out.circuits : []) as Array<Record<string, unknown>>;
    const earthing = (out.earthing ?? null) as Record<string, unknown> | null;
    const balancing = (out.phase_balancing ?? null) as Record<string, unknown> | null;

    const canEditCircuits = hasPermission(perms, 'buildings.update');
    const canRunStudies = hasPermission(perms, 'studies.run');

    return (
        <AppLayout
            title={`Calculs électriques IEC — ${building.code}`}
            subtitle={`${building.name} · ${PHASE_TYPE_LABELS[building.phase_type] ?? building.phase_type} ${building.nominal_voltage_v} V · Régime de neutre ${building.earthing_system}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Bâtiment
                        </Button>
                    </Link>
                    {canEditCircuits && (
                        <Button variant="accent" size="sm" onClick={openCreateCircuit}>
                            <Plus className="h-4 w-4" />
                            Ajouter un circuit
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={`Calculs électriques — ${building.code}`} />

            <ProjectContextBar project={project} building={building} activeStep="electrical" />

            {/* Calculation parameters bar */}
            <Card className="mb-6 p-4">
                <form onSubmit={runCalc} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
                    <InputField
                        label="Icc amont (kA)"
                        type="number"
                        step="0.5"
                        value={runForm.data.upstream_icc_ka}
                        onChange={(e) => runForm.setData('upstream_icc_ka', e.target.value)}
                        error={runForm.errors.upstream_icc_ka}
                    />
                    <InputField
                        label="Résistivité sol ρ (Ω·m)"
                        type="number"
                        value={runForm.data.soil_resistivity_ohm_m}
                        onChange={(e) => runForm.setData('soil_resistivity_ohm_m', e.target.value)}
                        error={runForm.errors.soil_resistivity_ohm_m}
                    />
                    <InputField
                        label="Longueur piquet (m)"
                        type="number"
                        step="0.5"
                        value={runForm.data.rod_length_m}
                        onChange={(e) => runForm.setData('rod_length_m', e.target.value)}
                        error={runForm.errors.rod_length_m}
                    />
                    <InputField
                        label="Nb piquets"
                        type="number"
                        value={runForm.data.rod_count}
                        onChange={(e) => runForm.setData('rod_count', e.target.value)}
                        error={runForm.errors.rod_count}
                    />
                    <SelectField
                        label="DDR IΔn (mA)"
                        value={runForm.data.rcd_sensitivity_ma}
                        onChange={(e) => runForm.setData('rcd_sensitivity_ma', e.target.value)}
                    >
                        <option value="30">30 mA</option>
                        <option value="100">100 mA</option>
                        <option value="300">300 mA</option>
                        <option value="500">500 mA</option>
                    </SelectField>
                    {canRunStudies ? (
                        <Button type="submit" variant="primary" loading={runForm.processing}>
                            <Calculator className="h-4 w-4" />
                            Calculer IEC
                        </Button>
                    ) : (
                        <div className="text-xs text-muted">Lecture seule</div>
                    )}
                </form>
            </Card>

            {/* Circuits Table */}
            <Card className="overflow-hidden" accentTop>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
                    <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-text">
                        <Cable className="h-4 w-4 text-primary" aria-hidden="true" />
                        Circuits & Note de calcul câbles / protections ({circuits.length})
                    </h2>
                    <Link
                        href={routeUrl('calculators.index')}
                        className="text-xs font-medium text-primary hover:underline"
                    >
                        Ouvrir les calculateurs autonomes →
                    </Link>
                </div>
                <div className="overflow-x-auto">
                    {circuits.length === 0 ? (
                        <div className="p-6">
                            <EmptyState
                                icon={Cable}
                                title="Aucun circuit électrique saisi"
                                description="Déclarez les départs (éclairage, prises, moteurs, strings PV, liaisons batteries) pour dimensionner les sections et protections IEC 60364."
                                action={
                                    canEditCircuits && (
                                        <Button variant="primary" size="sm" onClick={openCreateCircuit}>
                                            <Plus className="h-4 w-4" />
                                            Ajouter un circuit
                                        </Button>
                                    )
                                }
                            />
                        </div>
                    ) : (
                        <table className="min-w-full divide-y divide-border text-xs">
                            <thead className="bg-surface-raised text-left font-semibold text-muted uppercase">
                                <tr>
                                    <th className="px-4 py-2.5">Code / Nom</th>
                                    <th className="px-4 py-2.5" title="Phase du circuit et tension d’alimentation U (V)">Phase / U</th>
                                    <th className="px-4 py-2.5 text-right" title="Puissance du circuit (W) et longueur du câble (m)">P (W) / L (m)</th>
                                    <th className="px-4 py-2.5 text-right" title="Ib : courant d’emploi, intensité réellement appelée par le circuit">Ib (A)</th>
                                    <th className="px-4 py-2.5 text-right" title="Section du conducteur retenue">Section (mm²)</th>
                                    <th className="px-4 py-2.5 text-right" title="ΔU : chute de tension le long du câble (limite 3 % éclairage, 5 % autres usages)">ΔU (%)</th>
                                    <th className="px-4 py-2.5 text-right" title="Icc fin : courant de court-circuit en bout de ligne ; le pouvoir de coupure de la protection doit le dépasser">Icc fin (kA)</th>
                                    <th className="px-4 py-2.5">Protection recommandée</th>
                                    <th className="px-4 py-2.5 text-right"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {circuits.map((c) => {
                                    const calc = calcCircuits.find((x) => x.code === c.code);
                                    const vdropOk = calc ? Boolean(calc.vdrop_compliant ?? true) : true;
                                    return (
                                        <tr key={c.id} className="hover:bg-surface-raised/60">
                                            <td className="px-4 py-2.5">
                                                <div className="font-mono font-semibold text-primary">{c.code}</div>
                                                <div className="text-text">{c.name}</div>
                                                <div className="text-[11px] text-muted">
                                                    {CIRCUIT_TYPE_LABELS[c.circuit_type] ?? c.circuit_type} · Pose {c.installation_method} · {c.insulation_type} · {c.ambient_temp_c}°C · Grp ×{c.grouping_circuits_count}
                                                </div>
                                            </td>
                                            <td className="px-4 py-2.5 font-mono">
                                                <Badge tone={c.phase_assignment === 'DC' ? 'accent' : 'info'}>{c.phase_assignment}</Badge>{' '}
                                                <span className="tabular-nums">{c.voltage_v} V</span>
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {formatNumber(c.power_w, 0)} W / {formatNumber(c.length_m, 1)} m
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                                                {c.calculated_current_a !== null ? formatNumber(c.calculated_current_a, 2) : '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-text tabular-nums">
                                                {c.calculated_section_mm2 ? `${formatNumber(c.calculated_section_mm2, 1)} mm² ${c.conductor_material}` : '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {c.calculated_vdrop_pct !== null ? (
                                                    <Badge tone={vdropOk ? 'success' : 'danger'}>
                                                        {formatNumber(c.calculated_vdrop_pct, 2)} %
                                                    </Badge>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {c.calculated_icc_ka !== null ? formatNumber(c.calculated_icc_ka, 2) : '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-[11px] text-muted">
                                                {String(calc?.protection_recommendation ?? 'Lancer le calcul')}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                {canEditCircuits && (
                                                    <div className="inline-flex items-center gap-1">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => openEditCircuit(c)}
                                                            aria-label={`Modifier ${c.code}`}
                                                            title="Modifier"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => setDeletingCircuit(c)}
                                                            aria-label={`Supprimer ${c.code}`}
                                                            title="Supprimer"
                                                            className="text-danger hover:text-danger"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </Card>

            {/* Earthing + Phase Balancing + Diagnostics */}
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <div className="space-y-5">
                    {earthing && (
                        <Card className="p-5">
                            <div className="flex items-center justify-between">
                                <h3 className="flex items-center gap-2 font-heading text-sm font-semibold text-text">
                                    <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                                    Mise à la terre ({String(earthing.earthing_system ?? '')})
                                </h3>
                                <Badge tone={earthing.is_compliant ? 'success' : 'danger'}>
                                    {earthing.is_compliant ? 'Conforme (tension de contact ≤ UL)' : 'Non conforme'}
                                </Badge>
                            </div>
                            <p className="mt-1.5 text-xs text-muted">
                                {earthingDescription(String(earthing.earthing_system ?? ''))} UL : tension de contact
                                limite que le défaut ne doit pas dépasser (50 V en local sec).
                            </p>
                            <div className="mt-3 grid grid-cols-3 gap-3 text-xs tabular-nums">
                                <div className="rounded border border-border bg-surface-raised p-3">
                                    <div className="text-muted">Résistance Rt</div>
                                    <div className="mt-1 font-mono text-base font-bold text-text">
                                        {formatUnit(earthing.effective_resistance_ohm as number | undefined, 'Ω', 2)}
                                    </div>
                                </div>
                                <div className="rounded border border-border bg-surface-raised p-3">
                                    <div className="text-muted">Tension contact Uc</div>
                                    <div className="mt-1 font-mono text-base font-bold text-text">
                                        {formatUnit(earthing.touch_voltage_v as number | undefined, 'V', 2)}
                                    </div>
                                </div>
                                <div className="rounded border border-border bg-surface-raised p-3">
                                    <div className="text-muted">Limite UL</div>
                                    <div className="mt-1 font-mono text-base font-bold text-text">
                                        ≤ {formatUnit((earthing.max_touch_voltage_limit_v as number | undefined) ?? 50, 'V', 0)}
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )}

                    {balancing && Boolean(balancing.applicable) && (
                        <Card className="p-5">
                            <div className="flex items-center justify-between">
                                <h3 className="flex items-center gap-2 font-heading text-sm font-semibold text-text">
                                    <Scale className="h-4 w-4 text-primary" aria-hidden="true" />
                                    Équilibrage des phases L1 / L2 / L3
                                </h3>
                                <Badge tone={balancing.is_balanced ? 'success' : 'warning'}>
                                    Déséquilibre : {formatNumber(balancing.imbalance_pct as number, 1)} %
                                </Badge>
                            </div>
                            <div className="mt-4 space-y-2.5">
                                {(['L1', 'L2', 'L3'] as const).map((ph) => {
                                    const loads = (balancing.phase_loads_w ?? {}) as Record<string, number>;
                                    const val = loads[ph] ?? 0;
                                    const maxVal = Math.max(1, loads.L1 ?? 0, loads.L2 ?? 0, loads.L3 ?? 0);
                                    return (
                                        <div key={ph}>
                                            <div className="flex justify-between text-xs font-medium text-text tabular-nums">
                                                <span>Phase {ph}</span>
                                                <span className="font-mono">{formatUnit(val, 'W', 0)}</span>
                                            </div>
                                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface-raised">
                                                <div
                                                    className="h-full rounded-full bg-accent"
                                                    style={{ width: `${Math.min(100, (val / maxVal) * 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-3 text-xs text-muted">
                                Déséquilibre atteignable après rééquilibrage proposé :{' '}
                                <span className="font-mono font-semibold text-success">
                                    {formatNumber(balancing.proposed_imbalance_pct as number, 1)} %
                                </span>
                            </div>
                        </Card>
                    )}
                </div>

                <IssuePanel run={currentRun} />
            </div>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingCircuit ? `Modifier le circuit ${editingCircuit.code}` : 'Ajouter un circuit électrique'}
            >
                <form onSubmit={submitCircuit} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <InputField
                            label="Code circuit"
                            required
                            value={circuitForm.data.code}
                            onChange={(e) => circuitForm.setData('code', e.target.value)}
                            error={circuitForm.errors.code}
                            placeholder="Ex. C-MOT-02"
                        />
                        <InputField
                            label="Libellé"
                            required
                            value={circuitForm.data.name}
                            onChange={(e) => circuitForm.setData('name', e.target.value)}
                            error={circuitForm.errors.name}
                        />
                        <SelectField
                            label="Type de circuit"
                            value={circuitForm.data.circuit_type}
                            onChange={(e) => circuitForm.setData('circuit_type', e.target.value)}
                        >
                            {Object.entries(CIRCUIT_TYPE_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </SelectField>
                        <SelectField
                            label="Phase"
                            value={circuitForm.data.phase_assignment}
                            onChange={(e) => {
                                const ph = e.target.value as ElectricalCircuit['phase_assignment'];
                                circuitForm.setData({
                                    ...circuitForm.data,
                                    phase_assignment: ph,
                                    voltage_v: ph === 'L1L2L3' ? '400' : ph === 'DC' ? '48' : '230',
                                });
                            }}
                        >
                            <option value="L1">L1 (Monophasé)</option>
                            <option value="L2">L2 (Monophasé)</option>
                            <option value="L3">L3 (Monophasé)</option>
                            <option value="L1L2L3">L1+L2+L3 (Triphasé)</option>
                            <option value="DC">DC (Courant continu)</option>
                        </SelectField>
                        <InputField
                            label="Tension (V)"
                            type="number"
                            required
                            value={circuitForm.data.voltage_v}
                            onChange={(e) => circuitForm.setData('voltage_v', e.target.value)}
                            error={circuitForm.errors.voltage_v}
                        />
                        <InputField
                            label="Puissance (W)"
                            type="number"
                            required
                            value={circuitForm.data.power_w}
                            onChange={(e) => circuitForm.setData('power_w', e.target.value)}
                            error={circuitForm.errors.power_w}
                        />
                        <InputField
                            label="Longueur aller simple (m)"
                            type="number"
                            step="0.5"
                            required
                            value={circuitForm.data.length_m}
                            onChange={(e) => circuitForm.setData('length_m', e.target.value)}
                            error={circuitForm.errors.length_m}
                        />
                        <InputField
                            label="cos(φ)"
                            type="number"
                            step="0.01"
                            required
                            value={circuitForm.data.power_factor}
                            onChange={(e) => circuitForm.setData('power_factor', e.target.value)}
                            error={circuitForm.errors.power_factor}
                        />
                        <SelectField
                            label="Conducteur"
                            value={circuitForm.data.conductor_material}
                            onChange={(e) => circuitForm.setData('conductor_material', e.target.value as 'Cu' | 'Al')}
                        >
                            <option value="Cu">Cuivre (Cu)</option>
                            <option value="Al">Aluminium (Al)</option>
                        </SelectField>
                        <SelectField
                            label="Isolant"
                            value={circuitForm.data.insulation_type}
                            onChange={(e) => circuitForm.setData('insulation_type', e.target.value as 'PVC' | 'XLPE')}
                        >
                            <option value="XLPE">PR / XLPE (90°C)</option>
                            <option value="PVC">PVC (70°C)</option>
                        </SelectField>
                        <SelectField
                            label="Mode de pose (IEC 60364)"
                            value={circuitForm.data.installation_method}
                            onChange={(e) => circuitForm.setData('installation_method', e.target.value as ElectricalCircuit['installation_method'])}
                        >
                            <option value="C">C — Fixé sur paroi / chemin de câbles</option>
                            <option value="B1">B1 — Conduit encastré (conducteurs)</option>
                            <option value="B2">B2 — Conduit encastré (multiconducteur)</option>
                            <option value="E">E — Chemin de câbles perforé / air libre</option>
                            <option value="D">D — Enterré sous fourreau</option>
                        </SelectField>
                        <InputField
                            label="Température ambiante (°C)"
                            type="number"
                            required
                            value={circuitForm.data.ambient_temp_c}
                            onChange={(e) => circuitForm.setData('ambient_temp_c', e.target.value)}
                            error={circuitForm.errors.ambient_temp_c}
                        />
                        <InputField
                            label="Nb circuits groupés (facteur kg)"
                            type="number"
                            min={1}
                            max={20}
                            required
                            value={circuitForm.data.grouping_circuits_count}
                            onChange={(e) => circuitForm.setData('grouping_circuits_count', e.target.value)}
                            error={circuitForm.errors.grouping_circuits_count}
                            hint="Nombre de circuits jointifs dans le même chemin de câbles"
                        />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={circuitForm.processing}>
                            {editingCircuit ? 'Mettre à jour le circuit' : 'Ajouter le circuit'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deletingCircuit)}
                onClose={() => setDeletingCircuit(null)}
                onConfirm={confirmDeleteCircuit}
                title="Supprimer ce circuit ?"
                message={deletingCircuit ? `Le circuit ${deletingCircuit.code} (${deletingCircuit.name}) sera définitivement supprimé.` : ''}
                confirmLabel="Supprimer"
                tone="danger"
            />
        </AppLayout>
    );
}
