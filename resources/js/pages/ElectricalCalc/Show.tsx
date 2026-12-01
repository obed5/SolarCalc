import React, { useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, Cable, Calculator, Pencil, Plus, Scale, ShieldCheck, Trash2 } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import IssuePanel from '@/components/domain/IssuePanel';
import { Badge, Button, Card, InputField, Modal, SelectField } from '@/components/ui/Primitives';
import type { Building, CalculationRun, ElectricalCircuit, Project } from '@/types';
import { routeUrl } from '@/lib/ziggy';

interface ElectricalShowProps {
    project: Project;
    building: Building;
    circuits: ElectricalCircuit[];
    currentRun: CalculationRun | null;
}

export default function ElectricalCalcShow({ project, building, circuits, currentRun }: ElectricalShowProps) {
    const [modalOpen, setModalOpen] = useState(false);
    const [editingCircuit, setEditingCircuit] = useState<ElectricalCircuit | null>(null);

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

    const removeCircuit = (id: number) => {
        router.delete(routeUrl('projects.buildings.electrical.circuits.destroy', [project.id, building.id, id]));
    };

    const out = (currentRun?.outputs_json ?? {}) as Record<string, unknown>;
    const calcCircuits = (Array.isArray(out.circuits) ? out.circuits : []) as Array<Record<string, unknown>>;
    const earthing = (out.earthing ?? null) as Record<string, unknown> | null;
    const balancing = (out.phase_balancing ?? null) as Record<string, unknown> | null;

    return (
        <AppLayout
            title={`Calculs électriques IEC — ${building.code}`}
            subtitle={`${building.name} · Réseau ${building.phase_type === 'three_phase' ? 'Triphasé' : 'Monophasé'} ${building.nominal_voltage_v} V · Neutre ${building.earthing_system}`}
            actions={
                <div className="flex items-center gap-2">
                    <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Bâtiment
                        </Button>
                    </Link>
                    <Button variant="accent" size="sm" onClick={openCreateCircuit}>
                        <Plus className="h-4 w-4" />
                        Ajouter un circuit
                    </Button>
                </div>
            }
        >
            <Head title={`Calculs électriques — ${building.code}`} />

            {/* Calculation parameters bar */}
            <Card className="mb-6 p-4">
                <form onSubmit={runCalc} className="grid items-end gap-3 sm:grid-cols-6">
                    <InputField
                        label="Icc amont (kA)"
                        type="number"
                        step="0.5"
                        value={runForm.data.upstream_icc_ka}
                        onChange={(e) => runForm.setData('upstream_icc_ka', e.target.value)}
                    />
                    <InputField
                        label="Résistivité sol ρ (Ω·m)"
                        type="number"
                        value={runForm.data.soil_resistivity_ohm_m}
                        onChange={(e) => runForm.setData('soil_resistivity_ohm_m', e.target.value)}
                    />
                    <InputField
                        label="Longueur piquet (m)"
                        type="number"
                        step="0.5"
                        value={runForm.data.rod_length_m}
                        onChange={(e) => runForm.setData('rod_length_m', e.target.value)}
                    />
                    <InputField
                        label="Nb piquets"
                        type="number"
                        value={runForm.data.rod_count}
                        onChange={(e) => runForm.setData('rod_count', e.target.value)}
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
                    <Button type="submit" variant="primary" disabled={runForm.processing}>
                        <Calculator className="h-4 w-4" />
                        Calculer IEC
                    </Button>
                </form>
            </Card>

            {/* Circuits Table */}
            <Card className="overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-3.5">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Cable className="h-4 w-4 text-amber-500" />
                        Circuits & Note de calcul câbles / protections ({circuits.length})
                    </h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                        <thead className="bg-slate-50 text-left font-semibold text-slate-600 uppercase">
                            <tr>
                                <th className="px-4 py-2.5">Code / Nom</th>
                                <th className="px-4 py-2.5">Phase / U</th>
                                <th className="px-4 py-2.5 text-right">P (W) / L (m)</th>
                                <th className="px-4 py-2.5 text-right">Ib (A)</th>
                                <th className="px-4 py-2.5 text-right">Section (mm²)</th>
                                <th className="px-4 py-2.5 text-right">ΔU (%)</th>
                                <th className="px-4 py-2.5 text-right">Icc fin (kA)</th>
                                <th className="px-4 py-2.5">Protection recommandée</th>
                                <th className="px-4 py-2.5"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {circuits.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                                        Aucun circuit saisi.
                                    </td>
                                </tr>
                            ) : (
                                circuits.map((c) => {
                                    const calc = calcCircuits.find((x) => x.code === c.code);
                                    return (
                                        <tr key={c.id} className="hover:bg-slate-50">
                                            <td className="px-4 py-2.5">
                                                <div className="font-mono font-semibold text-amber-700">{c.code}</div>
                                                <div className="text-slate-800">{c.name}</div>
                                            </td>
                                            <td className="px-4 py-2.5 font-mono">
                                                <Badge tone="blue">{c.phase_assignment}</Badge> {c.voltage_v} V
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {c.power_w} W / {c.length_m} m
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                                                {c.calculated_current_a ?? '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                                                {c.calculated_section_mm2 ? `${c.calculated_section_mm2} mm² ${c.conductor_material}` : '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {c.calculated_vdrop_pct !== null ? `${c.calculated_vdrop_pct}%` : '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                {c.calculated_icc_ka ?? '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-[11px] text-slate-600">
                                                {String(calc?.protection_recommendation ?? 'Lancer le calcul')}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditCircuit(c)}
                                                        title="Modifier"
                                                        className="text-slate-500 hover:text-amber-700"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeCircuit(c.id)}
                                                        title="Supprimer"
                                                        className="text-rose-500 hover:text-rose-700"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Earthing + Phase Balancing + Diagnostics */}
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <div className="space-y-5">
                    {earthing && (
                        <Card className="p-5">
                            <div className="flex items-center justify-between">
                                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                    Mise à la terre ({String(earthing.earthing_system ?? '')})
                                </h3>
                                <Badge tone={earthing.is_compliant ? 'emerald' : 'rose'}>
                                    {earthing.is_compliant ? 'Conforme' : 'Non conforme'}
                                </Badge>
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-3 text-xs tabular-nums">
                                <div className="rounded-lg bg-slate-50 p-3">
                                    <div className="text-slate-500">Résistance Rt</div>
                                    <div className="font-mono text-base font-bold text-slate-900">
                                        {String(earthing.effective_resistance_ohm ?? '—')} Ω
                                    </div>
                                </div>
                                <div className="rounded-lg bg-slate-50 p-3">
                                    <div className="text-slate-500">Tension contact Uc</div>
                                    <div className="font-mono text-base font-bold text-slate-900">
                                        {String(earthing.touch_voltage_v ?? '—')} V
                                    </div>
                                </div>
                                <div className="rounded-lg bg-slate-50 p-3">
                                    <div className="text-slate-500">Limite UL</div>
                                    <div className="font-mono text-base font-bold text-slate-900">
                                        ≤ {String(earthing.max_touch_voltage_limit_v ?? 50)} V
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )}

                    {balancing && Boolean(balancing.applicable) && (
                        <Card className="p-5">
                            <div className="flex items-center justify-between">
                                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                    <Scale className="h-4 w-4 text-sky-600" />
                                    Équilibrage des phases L1 / L2 / L3
                                </h3>
                                <Badge tone={balancing.is_balanced ? 'emerald' : 'amber'}>
                                    Déséquilibre : {String(balancing.imbalance_pct ?? 0)}%
                                </Badge>
                            </div>
                            <div className="mt-4 space-y-2.5">
                                {(['L1', 'L2', 'L3'] as const).map((ph) => {
                                    const loads = (balancing.phase_loads_w ?? {}) as Record<string, number>;
                                    const val = loads[ph] ?? 0;
                                    const maxVal = Math.max(1, loads.L1 ?? 0, loads.L2 ?? 0, loads.L3 ?? 0);
                                    return (
                                        <div key={ph}>
                                            <div className="flex justify-between text-xs font-medium text-slate-700 tabular-nums">
                                                <span>Phase {ph}</span>
                                                <span className="font-mono">{val} W</span>
                                            </div>
                                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                                <div
                                                    className="h-full rounded-full bg-amber-500"
                                                    style={{ width: `${Math.min(100, (val / maxVal) * 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-3 text-xs text-slate-500">
                                Déséquilibre atteignable après rééquilibrage proposé :{' '}
                                <span className="font-mono font-semibold text-emerald-700">
                                    {String(balancing.proposed_imbalance_pct ?? 0)}%
                                </span>
                            </div>
                        </Card>
                    )}
                </div>

                <IssuePanel run={currentRun} />
            </div>

            <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingCircuit ? `Modifier le circuit ${editingCircuit.code}` : 'Ajouter un circuit électrique'}>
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
                            <option value="lighting">Éclairage</option>
                            <option value="socket">Prises</option>
                            <option value="motor">Moteur</option>
                            <option value="hvac">Climatisation / HVAC</option>
                            <option value="pv_dc">String PV (DC)</option>
                            <option value="battery_dc">Liaison Batterie (DC)</option>
                            <option value="inverter_ac">Sortie Onduleur (AC)</option>
                            <option value="feeder">Colonne / Feeder</option>
                            <option value="control">Commande</option>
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
                        />
                        <InputField
                            label="Puissance (W)"
                            type="number"
                            required
                            value={circuitForm.data.power_w}
                            onChange={(e) => circuitForm.setData('power_w', e.target.value)}
                        />
                        <InputField
                            label="Longueur aller simple (m)"
                            type="number"
                            required
                            value={circuitForm.data.length_m}
                            onChange={(e) => circuitForm.setData('length_m', e.target.value)}
                        />
                        <InputField
                            label="cos(φ)"
                            type="number"
                            step="0.01"
                            required
                            value={circuitForm.data.power_factor}
                            onChange={(e) => circuitForm.setData('power_factor', e.target.value)}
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
                        />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={circuitForm.processing}>
                            Ajouter le circuit
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
