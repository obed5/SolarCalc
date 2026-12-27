import React, { useState } from 'react';
import { Head } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity,
    ArrowLeftRight,
    BatteryCharging,
    Cable,
    Lightbulb,
    ShieldCheck,
    Sun,
    Zap,
} from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { EARTHING_SYSTEMS, TERMS, earthingDescription, describeOption, normProfileDescription } from '@/lib/glossary';
import { Term } from '@/components/ui/Term';
import {
    AlertBanner,
    Badge,
    Button,
    Card,
    CheckboxField,
    InputField,
    KpiCard,
    SelectField,
    Tabs,
} from '@/components/ui/Primitives';
import { IssuePanel, type FormulaReference } from '@/components/domain/IssuePanel';
import type { CalculationRun, EngineIssue, NormProfile, StandardRef } from '@/types';
import { formatNumber } from '@/lib/format';

interface CalculatorsProps {
    normProfiles: NormProfile[];
    defaultNormProfileId: number | null;
    supportedUnits: string[];
}

interface CalcApiResponse {
    module_type?: string;
    status: CalculationRun['status'];
    engine_version?: string;
    inputs?: Record<string, unknown>;
    units?: Record<string, string>;
    formulas?: FormulaReference[];
    standards?: StandardRef[];
    outputs: Record<string, unknown>;
    assumptions: EngineIssue[];
    missing_data: EngineIssue[];
    warnings: EngineIssue[];
    errors: EngineIssue[];
}

export default function CalculatorsIndex({
    normProfiles,
    defaultNormProfileId,
    supportedUnits,
}: CalculatorsProps) {
    const [tab, setTab] = useState<'dc' | 'ac_1p' | 'ac_3p' | 'install' | 'solar_tools'>('dc');
    const [normId, setNormId] = useState<string>(defaultNormProfileId ? String(defaultNormProfileId) : '');
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<CalcApiResponse | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // DC state
    const [dc, setDc] = useState({
        voltage_v: '48',
        power_w: '2400',
        current_a: '',
        resistance_ohm: '',
        duration_h: '4',
        length_m: '12',
        conductor_material: 'Cu',
        insulation_type: 'XLPE',
        installation_method: 'C',
        ambient_temp_c: '35',
        grouping_circuits_count: '1',
        source_internal_resistance_ohm: '0.05',
    });

    // AC 1P state
    const [ac1, setAc1] = useState({
        voltage_v: '230',
        power_w: '3500',
        power_factor: '0.85',
        length_m: '25',
        usage: 'other',
        conductor_material: 'Cu',
        insulation_type: 'XLPE',
        installation_method: 'C',
        ambient_temp_c: '35',
        grouping_circuits_count: '1',
    });

    // AC 3P state
    const [ac3, setAc3] = useState({
        voltage_v: '400',
        power_w: '18000',
        power_factor: '0.85',
        length_m: '35',
        conductor_material: 'Cu',
        insulation_type: 'XLPE',
        installation_method: 'C',
        ambient_temp_c: '35',
        grouping_circuits_count: '1',
        phase_l1_w: '7000',
        phase_l2_w: '6000',
        phase_l3_w: '5000',
    });

    // Specialized installations
    const [installKind, setInstallKind] = useState<
        'lighting' | 'sockets' | 'specialized_circuit' | 'panel_board' | 'earthing_rcd' | 'surge_protection'
    >('lighting');
    const [installParams, setInstallParams] = useState<Record<string, string | boolean>>({
        area_m2: '48',
        target_lux: '300',
        fixture_lumens: '3600',
        fixture_power_w: '36',
        length_m: '20',
        socket_count: '12',
        section_mm2: '2.5',
        power_w: '4500',
        is_three_phase: false,
        is_motor: true,
        total_installed_w: '25000',
        diversity_factor: '0.70',
        reserve_pct: '20',
        circuits_count: '14',
        earthing_system: 'TT',
        measured_resistance_ohm: '45',
        soil_resistivity_ohm_m: '',
        rod_length_m: '2',
        rod_count: '2',
        rcd_sensitivity_ma: '30',
        wet_location: false,
        has_inverter_or_vfd: true,
        keraunic_ng: '4.5',
        has_lightning_rod: false,
        overhead_supply: true,
        pv_cable_length_m: '25',
        critical_equipment: true,
    });

    // MPPT/PWM + Unit converter
    const [ctrl, setCtrl] = useState({
        controller_type: 'MPPT',
        battery_bus_voltage_v: '48',
        panel_power_wp: '550',
        panel_voc_v: '49.8',
        panel_vmpp_v: '41.9',
        panel_isc_a: '13.9',
        panel_temp_coeff_voc_pct: '-0.30',
        panels_per_string: '4',
        parallel_strings: '2',
        site_temp_min_c: '12',
        site_temp_max_c: '38',
        controller_max_input_v: '250',
        controller_max_charge_a: '100',
        controller_max_pv_w: '5800',
        controller_battery_v: '48',
    });

    const [unitConv, setUnitConv] = useState({ value: '1500', from_unit: 'W', to_unit: 'kW' });
    const [unitOutput, setUnitOutput] = useState<string | null>(null);

    const activeNorm = normProfiles.find((n) => String(n.id) === normId) ?? normProfiles[0];

    const runCalculator = async (calculator: string, params: Record<string, unknown>) => {
        setRunning(true);
        setErrorMsg(null);
        try {
            const { data } = await axios.post<CalcApiResponse>('/calculators/run', {
                calculator,
                norm_profile_id: normId ? Number(normId) : null,
                params,
            });
            setResult(data);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du calcul.');
        } finally {
            setRunning(false);
        }
    };

    const runUnitConvert = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const { data } = await axios.post<CalcApiResponse>('/calculators/run', {
                calculator: 'unit_convert',
                params: unitConv,
            });
            const val = data.outputs?.converted as number | undefined;
            setUnitOutput(val !== undefined ? `${formatNumber(val, 6)} ${unitConv.to_unit}` : '—');
        } catch {
            setUnitOutput('Conversion impossible (dimensions incompatibles).');
        }
    };

    const pseudoRun: (CalculationRun & { formulas_json?: FormulaReference[] }) | null = result
        ? {
              id: 0,
              module_type: result.module_type ?? tab,
              version_number: 1,
              is_current: true,
              engine_version: result.engine_version ?? '2.0.0',
              status: result.status,
              inputs_json: result.inputs ?? {},
              units_json: result.units ?? {},
              formulas_json: result.formulas ?? [],
              standards: result.standards ?? [],
              assumptions_json: result.assumptions ?? [],
              missing_data_json: result.missing_data ?? [],
              warnings_json: result.warnings ?? [],
              errors_json: result.errors ?? [],
              outputs_json: result.outputs ?? {},
              created_at: new Date().toISOString(),
          }
        : null;

    const cable = (result?.outputs?.cable ?? null) as Record<string, unknown> | null;

    return (
        <AppLayout
            title="Calculateurs électriques & solaires indépendants"
            subtitle="Accès direct sans créer de projet — moteurs purs IEC, hypothèses explicites et formules documentées"
        >
            <Head title="Calculateurs rapides" />

            {/* Normative Profile Context Selector */}
            <Card accentTop className="mb-5 p-4">
                <div className="grid gap-4 md:grid-cols-3 md:items-center">
                    <SelectField
                        label="Profil normatif actif"
                        hint={normProfileDescription(normProfiles.find((n) => String(n.id) === String(normId)))}
                        value={normId}
                        onChange={(e) => setNormId(e.target.value)}
                    >
                        {normProfiles.map((n) => (
                            <option key={n.id} value={n.id}>
                                {n.code} — {n.name} (éd. {n.edition_version ?? '2024'})
                            </option>
                        ))}
                    </SelectField>
                    <div className="md:col-span-2">
                        {activeNorm && (
                            <div className="rounded border border-border bg-bg p-3 text-xs">
                                <div className="flex flex-wrap items-center gap-2 font-medium text-text">
                                    <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                                    <span>{activeNorm.standard_reference}</span>
                                    <Badge tone="primary">Éd. {activeNorm.edition_version ?? '2024'}</Badge>
                                </div>
                                <div className="mt-1 text-muted">
                                    Seuils ΔU : DC ≤ {activeNorm.max_vdrop_dc_pct ?? 2} % · Éclairage ≤{' '}
                                    {activeNorm.max_vdrop_ac_lighting_pct ?? 3} % · Autres AC ≤{' '}
                                    {activeNorm.max_vdrop_ac_other_pct ?? 5} % · Tension {activeNorm.nominal_voltage_mono_v ?? 230}/
                                    {activeNorm.nominal_voltage_tri_v ?? 400} V {activeNorm.frequency_hz ?? 50} Hz.
                                </div>
                                {activeNorm.limits_notes && (
                                    <div className="mt-0.5 text-warning">{activeNorm.limits_notes}</div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </Card>

            <Tabs
                activeKey={tab}
                onChange={(k) => {
                    setTab(k as typeof tab);
                    setResult(null);
                    setErrorMsg(null);
                }}
                tabs={[
                    { key: 'dc', label: 'Électricité DC', icon: BatteryCharging },
                    { key: 'ac_1p', label: 'AC Monophasé (1~)', icon: Zap },
                    { key: 'ac_3p', label: 'AC Triphasé (3~)', icon: Activity },
                    { key: 'install', label: 'Installations spécialisées', icon: Lightbulb },
                    { key: 'solar_tools', label: 'Régulateur MPPT/PWM & Unités', icon: Sun },
                ]}
            />

            {errorMsg && (
                <AlertBanner tone="danger" className="mt-4">
                    {errorMsg}
                </AlertBanner>
            )}

            <div className="mt-5 grid gap-6 lg:grid-cols-12">
                {/* Left Input Panel */}
                <div className="space-y-4 lg:col-span-5">
                    {tab === 'dc' && (
                        <Card className="p-5">
                            <h2 className="font-heading text-sm font-bold text-text">
                                Calculateur DC — Loi d&apos;Ohm, Câbles, Protections &amp; Icc
                            </h2>
                            <p className="mt-1 text-xs text-muted">
                                Renseignez au moins 2 grandeurs parmi Tension, Puissance, Courant ou Résistance.
                            </p>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    runCalculator('dc', dc);
                                }}
                                className="mt-4 space-y-3"
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    <InputField label="Tension DC" unit="V" type="number" step="0.1" value={dc.voltage_v} onChange={(e) => setDc({ ...dc, voltage_v: e.target.value })} />
                                    <InputField label="Puissance" unit="W" type="number" step="0.1" value={dc.power_w} onChange={(e) => setDc({ ...dc, power_w: e.target.value })} />
                                    <InputField label="Courant (optionnel)" unit="A" type="number" step="0.01" value={dc.current_a} onChange={(e) => setDc({ ...dc, current_a: e.target.value })} />
                                    <InputField label="Résistance (optionnel)" unit="Ω" type="number" step="0.01" value={dc.resistance_ohm} onChange={(e) => setDc({ ...dc, resistance_ohm: e.target.value })} />
                                    <InputField label="Durée (énergie)" unit="h" type="number" step="0.5" value={dc.duration_h} onChange={(e) => setDc({ ...dc, duration_h: e.target.value })} />
                                    <InputField label="Longueur câble (aller)" unit="m" type="number" step="0.5" value={dc.length_m} onChange={(e) => setDc({ ...dc, length_m: e.target.value })} />
                                    <SelectField label="Conducteur" value={dc.conductor_material} onChange={(e) => setDc({ ...dc, conductor_material: e.target.value })}>
                                        <option value="Cu">Cuivre (Cu)</option>
                                        <option value="Al">Aluminium (Al ≥ 16 mm²)</option>
                                    </SelectField>
                                    <SelectField label="Isolant" value={dc.insulation_type} onChange={(e) => setDc({ ...dc, insulation_type: e.target.value })}>
                                        <option value="XLPE">XLPE / R2V (90 °C)</option>
                                        <option value="PVC">PVC (70 °C)</option>
                                    </SelectField>
                                    <SelectField label="Mode de pose" value={dc.installation_method} onChange={(e) => setDc({ ...dc, installation_method: e.target.value })}>
                                        <option value="B1">B1 — Conduit encastré</option>
                                        <option value="B2">B2 — Conduit multiconducteur</option>
                                        <option value="C">C — Apparent sur paroi</option>
                                        <option value="E">E — Chemin de câbles</option>
                                        <option value="D">D — Enterré</option>
                                    </SelectField>
                                    <InputField label="Temp. ambiante" unit="°C" type="number" value={dc.ambient_temp_c} onChange={(e) => setDc({ ...dc, ambient_temp_c: e.target.value })} />
                                    <InputField label="Circuits groupés" type="number" min={1} max={20} value={dc.grouping_circuits_count} onChange={(e) => setDc({ ...dc, grouping_circuits_count: e.target.value })} />
                                    <InputField label="R interne source (Icc)" unit="Ω" type="number" step="0.005" value={dc.source_internal_resistance_ohm} onChange={(e) => setDc({ ...dc, source_internal_resistance_ohm: e.target.value })} />
                                </div>
                                <Button type="submit" loading={running} className="w-full">
                                    Calculer en DC
                                </Button>
                            </form>
                        </Card>
                    )}

                    {tab === 'ac_1p' && (
                        <Card className="p-5">
                            <h2 className="font-heading text-sm font-bold text-text">Calculateur AC Monophasé (1~)</h2>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    runCalculator('ac_1p', ac1);
                                }}
                                className="mt-4 space-y-3"
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    <InputField label="Tension nominale" unit="V" type="number" value={ac1.voltage_v} onChange={(e) => setAc1({ ...ac1, voltage_v: e.target.value })} />
                                    <InputField label="Puissance active P" unit="W" type="number" value={ac1.power_w} onChange={(e) => setAc1({ ...ac1, power_w: e.target.value })} />
                                    <InputField label="Facteur de puissance" unit="cos φ" type="number" step="0.01" min={0.1} max={1} value={ac1.power_factor} onChange={(e) => setAc1({ ...ac1, power_factor: e.target.value })} />
                                    <InputField label="Longueur câble" unit="m" type="number" step="0.5" value={ac1.length_m} onChange={(e) => setAc1({ ...ac1, length_m: e.target.value })} />
                                    <SelectField label="Usage (limite ΔU)" value={ac1.usage} onChange={(e) => setAc1({ ...ac1, usage: e.target.value })}>
                                        <option value="other">Force motrice / Prises / Autres</option>
                                        <option value="lighting">Éclairage (seuil strict)</option>
                                    </SelectField>
                                    <SelectField label="Conducteur" value={ac1.conductor_material} onChange={(e) => setAc1({ ...ac1, conductor_material: e.target.value })}>
                                        <option value="Cu">Cuivre (Cu)</option>
                                        <option value="Al">Aluminium (Al)</option>
                                    </SelectField>
                                    <SelectField label="Isolant" value={ac1.insulation_type} onChange={(e) => setAc1({ ...ac1, insulation_type: e.target.value })}>
                                        <option value="XLPE">XLPE (90 °C)</option>
                                        <option value="PVC">PVC (70 °C)</option>
                                    </SelectField>
                                    <SelectField label="Mode de pose" value={ac1.installation_method} onChange={(e) => setAc1({ ...ac1, installation_method: e.target.value })}>
                                        <option value="B1">B1 — Encastré</option>
                                        <option value="C">C — Apparent</option>
                                        <option value="E">E — Chemin câbles</option>
                                        <option value="D">D — Enterré</option>
                                    </SelectField>
                                    <InputField label="Temp. ambiante" unit="°C" type="number" value={ac1.ambient_temp_c} onChange={(e) => setAc1({ ...ac1, ambient_temp_c: e.target.value })} />
                                    <InputField label="Circuits groupés" type="number" min={1} max={20} value={ac1.grouping_circuits_count} onChange={(e) => setAc1({ ...ac1, grouping_circuits_count: e.target.value })} />
                                </div>
                                <Button type="submit" loading={running} className="w-full">
                                    Calculer AC Monophasé
                                </Button>
                            </form>
                        </Card>
                    )}

                    {tab === 'ac_3p' && (
                        <Card className="p-5">
                            <h2 className="font-heading text-sm font-bold text-text">
                                Calculateur AC Triphasé (3~) &amp; Équilibrage
                            </h2>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    runCalculator('ac_3p', ac3);
                                }}
                                className="mt-4 space-y-3"
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    <InputField label="Tension composée U" unit="V" type="number" value={ac3.voltage_v} onChange={(e) => setAc3({ ...ac3, voltage_v: e.target.value })} />
                                    <InputField label="Puissance active P" unit="W" type="number" value={ac3.power_w} onChange={(e) => setAc3({ ...ac3, power_w: e.target.value })} />
                                    <InputField label="Facteur de puissance" unit="cos φ" type="number" step="0.01" min={0.1} max={1} value={ac3.power_factor} onChange={(e) => setAc3({ ...ac3, power_factor: e.target.value })} />
                                    <InputField label="Longueur câble" unit="m" type="number" value={ac3.length_m} onChange={(e) => setAc3({ ...ac3, length_m: e.target.value })} />
                                    <SelectField label="Conducteur" value={ac3.conductor_material} onChange={(e) => setAc3({ ...ac3, conductor_material: e.target.value })}>
                                        <option value="Cu">Cuivre (Cu)</option>
                                        <option value="Al">Aluminium (Al)</option>
                                    </SelectField>
                                    <SelectField label="Pose" value={ac3.installation_method} onChange={(e) => setAc3({ ...ac3, installation_method: e.target.value })}>
                                        <option value="C">C — Apparent</option>
                                        <option value="E">E — Chemin câbles</option>
                                        <option value="B1">B1 — Conduit</option>
                                        <option value="D">D — Enterré</option>
                                    </SelectField>
                                </div>
                                <div className="rounded border border-border bg-bg p-3">
                                    <div className="mb-2 text-xs font-semibold text-text">Contrôle équilibrage L1 / L2 / L3 (optionnel)</div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <InputField label="L1" unit="W" type="number" value={ac3.phase_l1_w} onChange={(e) => setAc3({ ...ac3, phase_l1_w: e.target.value })} />
                                        <InputField label="L2" unit="W" type="number" value={ac3.phase_l2_w} onChange={(e) => setAc3({ ...ac3, phase_l2_w: e.target.value })} />
                                        <InputField label="L3" unit="W" type="number" value={ac3.phase_l3_w} onChange={(e) => setAc3({ ...ac3, phase_l3_w: e.target.value })} />
                                    </div>
                                </div>
                                <Button type="submit" loading={running} className="w-full">
                                    Calculer AC Triphasé
                                </Button>
                            </form>
                        </Card>
                    )}

                    {tab === 'install' && (
                        <Card className="p-5">
                            <h2 className="font-heading text-sm font-bold text-text">Calculateurs d&apos;installations spécialisées</h2>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    runCalculator(installKind, installParams);
                                }}
                                className="mt-4 space-y-3"
                            >
                                <SelectField
                                    label="Domaine de calcul"
                                    value={installKind}
                                    onChange={(e) => {
                                        setInstallKind(e.target.value as typeof installKind);
                                        setResult(null);
                                    }}
                                >
                                    <option value="lighting">Éclairage (flux lumineux &amp; circuits)</option>
                                    <option value="sockets">Prises de courant 16 A / 20 A</option>
                                    <option value="specialized_circuit">Circuit spécialisé (Moteur / HVAC / Four)</option>
                                    <option value="panel_board">Tableau électrique &amp; Disjoncteur général</option>
                                    <option value="earthing_rcd">Mise à la terre &amp; Protection différentielle (DDR)</option>
                                    <option value="surge_protection">Protection contre les surtensions (SPD AC/DC)</option>
                                </SelectField>

                                {installKind === 'lighting' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <InputField label="Surface local" unit="m²" type="number" value={String(installParams.area_m2)} onChange={(e) => setInstallParams({ ...installParams, area_m2: e.target.value })} />
                                        <InputField label="Éclairement cible" unit="lux" type="number" value={String(installParams.target_lux)} onChange={(e) => setInstallParams({ ...installParams, target_lux: e.target.value })} />
                                        <InputField label="Flux / luminaire" unit="lm" type="number" value={String(installParams.fixture_lumens)} onChange={(e) => setInstallParams({ ...installParams, fixture_lumens: e.target.value })} />
                                        <InputField label="Puissance / luminaire" unit="W" type="number" value={String(installParams.fixture_power_w)} onChange={(e) => setInstallParams({ ...installParams, fixture_power_w: e.target.value })} />
                                    </div>
                                )}

                                {installKind === 'sockets' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <InputField label="Nombre de socles" type="number" value={String(installParams.socket_count)} onChange={(e) => setInstallParams({ ...installParams, socket_count: e.target.value })} />
                                        <SelectField label="Section prévue" value={String(installParams.section_mm2)} onChange={(e) => setInstallParams({ ...installParams, section_mm2: e.target.value })}>
                                            <option value="2.5">2,5 mm² Cu (20 A, max 12 socles)</option>
                                            <option value="1.5">1,5 mm² Cu (16 A, max 8 socles)</option>
                                        </SelectField>
                                        <InputField label="Longueur circuit" unit="m" type="number" value={String(installParams.length_m)} onChange={(e) => setInstallParams({ ...installParams, length_m: e.target.value })} />
                                    </div>
                                )}

                                {installKind === 'specialized_circuit' && (
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <InputField label="Puissance nominale" unit="W" type="number" value={String(installParams.power_w)} onChange={(e) => setInstallParams({ ...installParams, power_w: e.target.value })} />
                                            <InputField label="Longueur câble" unit="m" type="number" value={String(installParams.length_m)} onChange={(e) => setInstallParams({ ...installParams, length_m: e.target.value })} />
                                        </div>
                                        <CheckboxField label="Alimentation triphasée (3~)" checked={Boolean(installParams.is_three_phase)} onChange={(e) => setInstallParams({ ...installParams, is_three_phase: e.target.checked })} />
                                        <CheckboxField label="Charge inductive / Moteur (courbe D)" checked={Boolean(installParams.is_motor)} onChange={(e) => setInstallParams({ ...installParams, is_motor: e.target.checked })} />
                                    </div>
                                )}

                                {installKind === 'panel_board' && (
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <InputField label="Puissance installée" unit="W" type="number" value={String(installParams.total_installed_w)} onChange={(e) => setInstallParams({ ...installParams, total_installed_w: e.target.value })} />
                                            <InputField label="Foisonnement ks" type="number" step="0.05" value={String(installParams.diversity_factor)} onChange={(e) => setInstallParams({ ...installParams, diversity_factor: e.target.value })} />
                                            <InputField label="Réserve extension" unit="%" type="number" value={String(installParams.reserve_pct)} onChange={(e) => setInstallParams({ ...installParams, reserve_pct: e.target.value })} />
                                            <InputField label="Nombre de départs" type="number" value={String(installParams.circuits_count)} onChange={(e) => setInstallParams({ ...installParams, circuits_count: e.target.value })} />
                                        </div>
                                        <CheckboxField label="Tableau triphasé (400 V 3~+N+PE)" checked={Boolean(installParams.is_three_phase)} onChange={(e) => setInstallParams({ ...installParams, is_three_phase: e.target.checked })} />
                                    </div>
                                )}

                                {installKind === 'earthing_rcd' && (
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <SelectField label="Régime de neutre" hint={earthingDescription(String(installParams.earthing_system))} value={String(installParams.earthing_system)} onChange={(e) => setInstallParams({ ...installParams, earthing_system: e.target.value })}>
                                                {['TT', 'TN-S', 'IT'].map((code) => (
                                                    <option key={code} value={code}>
                                                        {EARTHING_SYSTEMS[code].option}
                                                    </option>
                                                ))}
                                            </SelectField>
                                            <SelectField label="Sensibilité DDR" value={String(installParams.rcd_sensitivity_ma)} onChange={(e) => setInstallParams({ ...installParams, rcd_sensitivity_ma: e.target.value })}>
                                                <option value="30">30 mA</option>
                                                <option value="100">100 mA</option>
                                                <option value="300">300 mA</option>
                                                <option value="500">500 mA</option>
                                            </SelectField>
                                            <InputField label="Rt mesurée (prioritaire)" unit="Ω" type="number" value={String(installParams.measured_resistance_ohm)} onChange={(e) => setInstallParams({ ...installParams, measured_resistance_ohm: e.target.value })} />
                                            <InputField label="ou Résistivité sol ρ" unit="Ω·m" type="number" value={String(installParams.soil_resistivity_ohm_m)} onChange={(e) => setInstallParams({ ...installParams, soil_resistivity_ohm_m: e.target.value })} />
                                        </div>
                                        <CheckboxField label="Local humide (UL = 25 V)" checked={Boolean(installParams.wet_location)} onChange={(e) => setInstallParams({ ...installParams, wet_location: e.target.checked })} />
                                        <CheckboxField label="Présence onduleur PV ou variateur" checked={Boolean(installParams.has_inverter_or_vfd)} onChange={(e) => setInstallParams({ ...installParams, has_inverter_or_vfd: e.target.checked })} />
                                    </div>
                                )}

                                {installKind === 'surge_protection' && (
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <InputField label="Densité foudre Ng" unit="imp/km²/an" type="number" step="0.5" value={String(installParams.keraunic_ng)} onChange={(e) => setInstallParams({ ...installParams, keraunic_ng: e.target.value })} />
                                            <InputField label="Longueur liaison PV" unit="m" type="number" value={String(installParams.pv_cable_length_m)} onChange={(e) => setInstallParams({ ...installParams, pv_cable_length_m: e.target.value })} />
                                        </div>
                                        <CheckboxField label="Présence d'un paratonnerre sur bâtiment" checked={Boolean(installParams.has_lightning_rod)} onChange={(e) => setInstallParams({ ...installParams, has_lightning_rod: e.target.checked })} />
                                        <CheckboxField label="Alimentation réseau aérienne" checked={Boolean(installParams.overhead_supply)} onChange={(e) => setInstallParams({ ...installParams, overhead_supply: e.target.checked })} />
                                    </div>
                                )}

                                <Button type="submit" loading={running} className="w-full">
                                    Exécuter le calcul
                                </Button>
                            </form>
                        </Card>
                    )}

                    {tab === 'solar_tools' && (
                        <>
                            <Card className="p-5">
                                <h2 className="font-heading text-sm font-bold text-text">
                                    Dimensionnement rapide Régulateur MPPT / PWM
                                </h2>
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        runCalculator('charge_controller', ctrl);
                                    }}
                                    className="mt-4 space-y-3"
                                >
                                    <div className="grid grid-cols-2 gap-3">
                                        <SelectField label="Technologie" hint={describeOption('controller_type', ctrl.controller_type)} value={ctrl.controller_type} onChange={(e) => setCtrl({ ...ctrl, controller_type: e.target.value })}>
                                            <option value="MPPT">MPPT</option>
                                            <option value="PWM">PWM</option>
                                        </SelectField>
                                        <SelectField label="Tension parc batterie" value={ctrl.battery_bus_voltage_v} onChange={(e) => setCtrl({ ...ctrl, battery_bus_voltage_v: e.target.value, controller_battery_v: e.target.value })}>
                                            <option value="12">12 V</option>
                                            <option value="24">24 V</option>
                                            <option value="48">48 V</option>
                                            <option value="96">96 V</option>
                                        </SelectField>
                                        <InputField label="Panneau Pcrête" unit="Wc" type="number" value={ctrl.panel_power_wp} onChange={(e) => setCtrl({ ...ctrl, panel_power_wp: e.target.value })} />
                                        <InputField label="Panneau Voc" unit="V" type="number" step="0.1" value={ctrl.panel_voc_v} onChange={(e) => setCtrl({ ...ctrl, panel_voc_v: e.target.value })} />
                                        <InputField label="Panneau Vmpp" unit="V" type="number" step="0.1" value={ctrl.panel_vmpp_v} onChange={(e) => setCtrl({ ...ctrl, panel_vmpp_v: e.target.value })} />
                                        <InputField label="Panneau Isc" unit="A" type="number" step="0.1" value={ctrl.panel_isc_a} onChange={(e) => setCtrl({ ...ctrl, panel_isc_a: e.target.value })} />
                                        <InputField label="Panneaux série (Ns)" type="number" min={1} value={ctrl.panels_per_string} onChange={(e) => setCtrl({ ...ctrl, panels_per_string: e.target.value })} />
                                        <InputField label="Chaînes parallèle (Np)" type="number" min={1} value={ctrl.parallel_strings} onChange={(e) => setCtrl({ ...ctrl, parallel_strings: e.target.value })} />
                                        <InputField label="V_in max régulateur" unit="V" type="number" value={ctrl.controller_max_input_v} onChange={(e) => setCtrl({ ...ctrl, controller_max_input_v: e.target.value })} />
                                        <InputField label="I_charge max unitaire" unit="A" type="number" value={ctrl.controller_max_charge_a} onChange={(e) => setCtrl({ ...ctrl, controller_max_charge_a: e.target.value })} />
                                    </div>
                                    <Button type="submit" loading={running} className="w-full">
                                        Vérifier le régulateur
                                    </Button>
                                </form>
                            </Card>

                            <Card className="p-5">
                                <h2 className="flex items-center gap-2 font-heading text-sm font-bold text-text">
                                    <ArrowLeftRight className="h-4 w-4 text-primary" aria-hidden="true" />
                                    Convertisseur d&apos;unités SI &amp; Électrotechnique
                                </h2>
                                <form onSubmit={runUnitConvert} className="mt-3 grid grid-cols-3 gap-2">
                                    <InputField label="Valeur" type="number" step="any" value={unitConv.value} onChange={(e) => setUnitConv({ ...unitConv, value: e.target.value })} />
                                    <SelectField label="De" value={unitConv.from_unit} onChange={(e) => setUnitConv({ ...unitConv, from_unit: e.target.value })}>
                                        {supportedUnits.map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </SelectField>
                                    <SelectField label="Vers" value={unitConv.to_unit} onChange={(e) => setUnitConv({ ...unitConv, to_unit: e.target.value })}>
                                        {supportedUnits.map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </SelectField>
                                    <Button type="submit" variant="secondary" className="col-span-3">
                                        Convertir
                                    </Button>
                                </form>
                                {unitOutput && (
                                    <div className="mt-3 rounded border border-border bg-bg px-3 py-2 font-mono text-sm font-semibold text-primary tabular-nums">
                                        Résultat : {unitOutput}
                                    </div>
                                )}
                            </Card>
                        </>
                    )}
                </div>

                {/* Right Results & Diagnostics Panel */}
                <div className="space-y-4 lg:col-span-7">
                    {!result ? (
                        <Card className="bg-tech-grid p-8 text-center">
                            <Cable className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
                            <h3 className="mt-3 font-heading text-sm font-bold text-text">
                                Prêt pour le calcul technique
                            </h3>
                            <p className="mt-1 text-xs text-muted">
                                Saisissez vos paramètres à gauche et cliquez sur calculer. Chaque résultat restitue les grandeurs avec unités explicites, les hypothèses normatives et les formules utilisées.
                            </p>
                        </Card>
                    ) : (
                        <>
                            <Card className="p-5">
                                <h3 className="font-heading text-sm font-bold text-text">Résultats calculés</h3>
                                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {Object.entries(result.outputs)
                                        .filter(([, v]) => v !== null && typeof v !== 'object')
                                        .map(([k, v]) => (
                                            <KpiCard
                                                key={k}
                                                label={k.replace(/_/g, ' ')}
                                                value={
                                                    typeof v === 'boolean'
                                                        ? v
                                                            ? 'OUI'
                                                            : 'NON'
                                                        : typeof v === 'number'
                                                        ? formatNumber(v, 3)
                                                        : String(v)
                                                }
                                                unit={result.units?.[k]}
                                                tone={typeof v === 'boolean' ? (v ? 'success' : 'danger') : 'primary'}
                                            />
                                        ))}
                                </div>

                                {cable && (
                                    <div className="mt-4 rounded border border-border bg-bg p-4 text-xs">
                                        <div className="font-heading text-xs font-bold text-text uppercase">
                                            Dimensionnement conducteur &amp; protection ({String(cable.material)} / {String(cable.insulation)} / Pose {String(cable.installation_method)})
                                        </div>
                                        <div className="mt-2 grid grid-cols-2 gap-2 font-mono tabular-nums sm:grid-cols-4">
                                            <div>Section : <strong className="text-primary">{formatNumber(cable.recommended_section_mm2 as number, 1)} mm²</strong></div>
                                            <div><Term term="iz">Iz</Term> corrigé : <strong>{formatNumber(cable.corrected_ampacity_iz_a as number, 1)} A</strong></div>
                                            <div><Term term="voltage_drop">ΔU</Term> : <strong>{formatNumber(cable.voltage_drop_pct as number, 2)} % ({formatNumber(cable.voltage_drop_v as number, 2)} V)</strong></div>
                                            <div>Facteurs : <strong>kT={String(cable.k_temp)} · kg={String(cable.k_group)}</strong></div>
                                        </div>
                                        <div className="mt-2 text-text">
                                            <strong>Protection :</strong> {String(cable.protection_label ?? '—')}
                                        </div>
                                    </div>
                                )}
                            </Card>

                            <IssuePanel run={pseudoRun} title="Hypothèses normatives, alertes & formules utilisées" />
                        </>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
