import React, { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, BatteryCharging, CheckCircle2, ShieldAlert, Sun } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import IssuePanel from '@/components/domain/IssuePanel';
import { Badge, Button, Card, InputField, SelectField } from '@/components/ui/Primitives';
import type { Building, CalculationRun, EquipmentItem, Project } from '@/types';
import { routeUrl } from '@/lib/ziggy';

interface SolarShowProps {
    project: Project;
    building: Building;
    energyRun: CalculationRun | null;
    pvRun: CalculationRun | null;
    batteryRun: CalculationRun | null;
    compatibilityRun: CalculationRun | null;
    panels: EquipmentItem[];
    batteries: EquipmentItem[];
    inverters: EquipmentItem[];
}

export default function SolarShow({
    project,
    building,
    energyRun,
    pvRun,
    batteryRun,
    compatibilityRun,
    panels,
    batteries,
    inverters,
}: SolarShowProps) {
    const [tab, setTab] = useState<'pv' | 'battery' | 'compatibility'>('pv');

    const pvForm = useForm({
        panel_id: panels[0]?.id ? String(panels[0].id) : '',
        hsp_hours_per_day: project.site_hsp_annual ? String(project.site_hsp_annual) : '',
        solar_data_source: project.solar_data_source ?? '',
        shading_loss_pct: String(building.shading_loss_pct ?? 0),
        soiling_loss_pct: '3',
        temperature_loss_pct: '8',
        dc_cable_loss_pct: '2',
        inverter_efficiency_pct: '95',
        coverage_target_pct: '100',
    });

    const batForm = useForm({
        battery_id: batteries[0]?.id ? String(batteries[0].id) : '',
        autonomy_days: '1.5',
        bus_voltage_v: '48',
        dod_pct: '85',
        round_trip_efficiency_pct: '95',
        autonomy_energy_fraction: '1.0',
    });

    const compForm = useForm({
        panel_id: panels[0]?.id ? String(panels[0].id) : '',
        inverter_id: inverters[0]?.id ? String(inverters[0].id) : '',
        panels_per_string: '9',
        strings_per_mppt: '1',
        used_mppt_count: '2',
    });

    const pvOut = (pvRun?.outputs_json ?? {}) as Record<string, unknown>;
    const batOut = (batteryRun?.outputs_json ?? {}) as Record<string, unknown>;
    const compOut = (compatibilityRun?.outputs_json ?? {}) as Record<string, unknown>;

    return (
        <AppLayout
            title={`Dimensionnement Solaire & Compatibilité — ${building.code}`}
            subtitle={`${building.name} · Bilan actuel : ${
                energyRun?.outputs_json?.daily_energy_kwh ?? 'non calculé'
            } kWh/j`}
            actions={
                <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                    <Button variant="secondary" size="sm">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Bâtiment
                    </Button>
                </Link>
            }
        >
            <Head title={`Dimensionnement Solaire — ${building.code}`} />

            {/* Tabs */}
            <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                {[
                    { id: 'pv' as const, label: '1. Champ Photovoltaïque', icon: Sun },
                    { id: 'battery' as const, label: '2. Parc Batteries & BMS', icon: BatteryCharging },
                    { id: 'compatibility' as const, label: '3. Onduleur & Compatibilité Strings/BMS', icon: CheckCircle2 },
                ].map((t) => {
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                                tab === t.id
                                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {t.label}
                        </button>
                    );
                })}
            </div>

            {/* TAB 1: PV SIZING */}
            {tab === 'pv' && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="p-5">
                        <h2 className="text-sm font-semibold text-slate-900">Paramètres du champ PV</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                pvForm.post(routeUrl('projects.buildings.solar.pv.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-4"
                        >
                            <SelectField
                                label="Panneau PV (catalogue)"
                                required
                                value={pvForm.data.panel_id}
                                onChange={(e) => pvForm.setData('panel_id', e.target.value)}
                                error={pvForm.errors.panel_id}
                            >
                                {panels.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.manufacturer} {p.model} ({String(p.specs_json.power_wp ?? '?')} Wc)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <InputField
                                    label="HSP site (h/j)"
                                    type="number"
                                    step="0.05"
                                    value={pvForm.data.hsp_hours_per_day}
                                    onChange={(e) => pvForm.setData('hsp_hours_per_day', e.target.value)}
                                />
                                <InputField
                                    label="Couverture cible (%)"
                                    type="number"
                                    value={pvForm.data.coverage_target_pct}
                                    onChange={(e) => pvForm.setData('coverage_target_pct', e.target.value)}
                                />
                                <InputField
                                    label="Pertes température (%)"
                                    type="number"
                                    step="0.5"
                                    value={pvForm.data.temperature_loss_pct}
                                    onChange={(e) => pvForm.setData('temperature_loss_pct', e.target.value)}
                                />
                                <InputField
                                    label="Pertes ombrage (%)"
                                    type="number"
                                    step="0.5"
                                    value={pvForm.data.shading_loss_pct}
                                    onChange={(e) => pvForm.setData('shading_loss_pct', e.target.value)}
                                />
                                <InputField
                                    label="Pertes salissure (%)"
                                    type="number"
                                    step="0.5"
                                    value={pvForm.data.soiling_loss_pct}
                                    onChange={(e) => pvForm.setData('soiling_loss_pct', e.target.value)}
                                />
                                <InputField
                                    label="Rendement onduleur (%)"
                                    type="number"
                                    step="0.5"
                                    value={pvForm.data.inverter_efficiency_pct}
                                    onChange={(e) => pvForm.setData('inverter_efficiency_pct', e.target.value)}
                                />
                            </div>
                            <InputField
                                label="Source données d'irradiance (HSP)"
                                value={pvForm.data.solar_data_source}
                                onChange={(e) => pvForm.setData('solar_data_source', e.target.value)}
                            />
                            <Button type="submit" variant="accent" disabled={pvForm.processing} className="w-full">
                                Calculer le dimensionnement PV
                            </Button>
                        </form>
                    </Card>

                    <div className="space-y-5">
                        {pvRun && Object.keys(pvOut).length > 0 && (
                            <Card className="p-5">
                                <h3 className="text-sm font-semibold text-slate-900">Résultats PV (v{pvRun.version_number})</h3>
                                <div className="mt-4 grid grid-cols-2 gap-3 text-sm tabular-nums">
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">Puissance installée</div>
                                        <div className="text-lg font-bold text-amber-700">
                                            {String(pvOut.installed_pv_kwp ?? 0)} kWc
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                            Requis : {String(pvOut.required_pv_kwp ?? 0)} kWc
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">Nombre de panneaux</div>
                                        <div className="text-lg font-bold text-slate-900">
                                            {String(pvOut.panel_count ?? 0)} unités
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                            PR = {String(pvOut.performance_ratio ?? '—')}
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">Production estimée</div>
                                        <div className="text-base font-bold text-emerald-700">
                                            {String(pvOut.estimated_daily_production_kwh ?? 0)} kWh/j
                                        </div>
                                        <div className="text-[11px] text-slate-500">
                                            {String(pvOut.estimated_annual_production_kwh ?? 0)} kWh/an
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">Surface & Poids</div>
                                        <div className="text-base font-bold text-slate-900">
                                            {String(pvOut.required_area_m2 ?? '—')} m²
                                        </div>
                                        <div className="text-[11px] text-slate-500">
                                            {String(pvOut.total_weight_kg ?? '—')} kg
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        )}
                        <IssuePanel run={pvRun} />
                    </div>
                </div>
            )}

            {/* TAB 2: BATTERY SIZING */}
            {tab === 'battery' && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="p-5">
                        <h2 className="text-sm font-semibold text-slate-900">Dimensionnement parc batteries & BMS</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                batForm.post(routeUrl('projects.buildings.solar.battery.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-4"
                        >
                            <SelectField
                                label="Modèle de batterie (catalogue)"
                                value={batForm.data.battery_id}
                                onChange={(e) => batForm.setData('battery_id', e.target.value)}
                            >
                                <option value="">Calcul théorique uniquement</option>
                                {batteries.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.manufacturer} {b.model} ({String(b.specs_json.energy_kwh ?? '?')} kWh)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <InputField
                                    label="Autonomie souhaitée (jours)"
                                    type="number"
                                    step="0.25"
                                    required
                                    value={batForm.data.autonomy_days}
                                    onChange={(e) => batForm.setData('autonomy_days', e.target.value)}
                                />
                                <SelectField
                                    label="Tension bus DC (V)"
                                    value={batForm.data.bus_voltage_v}
                                    onChange={(e) => batForm.setData('bus_voltage_v', e.target.value)}
                                >
                                    <option value="12">12 V</option>
                                    <option value="24">24 V</option>
                                    <option value="48">48 V</option>
                                    <option value="96">96 V</option>
                                    <option value="192">192 V</option>
                                    <option value="384">384 V (HV)</option>
                                    <option value="400">400 V (HV)</option>
                                </SelectField>
                                <InputField
                                    label="DoD maximal (%)"
                                    type="number"
                                    required
                                    value={batForm.data.dod_pct}
                                    onChange={(e) => batForm.setData('dod_pct', e.target.value)}
                                />
                                <InputField
                                    label="Rendement aller-retour (%)"
                                    type="number"
                                    required
                                    value={batForm.data.round_trip_efficiency_pct}
                                    onChange={(e) => batForm.setData('round_trip_efficiency_pct', e.target.value)}
                                />
                            </div>
                            <Button type="submit" variant="accent" disabled={batForm.processing} className="w-full">
                                Calculer le parc batteries
                            </Button>
                        </form>
                    </Card>

                    <div className="space-y-5">
                        {batteryRun && Object.keys(batOut).length > 0 && (
                            <Card className="p-5">
                                <h3 className="text-sm font-semibold text-slate-900">
                                    Résultats Batteries (v{batteryRun.version_number})
                                </h3>
                                <div className="mt-4 grid grid-cols-2 gap-3 text-sm tabular-nums">
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">Capacité installée</div>
                                        <div className="text-lg font-bold text-emerald-700">
                                            {String(batOut.installed_energy_kwh ?? 0)} kWh
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                            {String(batOut.installed_capacity_ah ?? 0)} Ah @ {String(batOut.bus_voltage_v ?? 48)} V
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">Configuration S × P</div>
                                        <div className="text-lg font-bold text-slate-900">
                                            {String(batOut.series_count ?? '—')}S × {String(batOut.parallel_strings ?? '—')}P
                                        </div>
                                        <div className="text-[11px] text-slate-500">
                                            Total : {String(batOut.total_modules ?? '—')} modules · Autonomie {String(batOut.actual_autonomy_days ?? '—')} j
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">BMS Décharge max / Requis</div>
                                        <div className="text-base font-bold text-slate-900">
                                            {String(batOut.bms_max_discharge_current_a ?? '—')} A / {String(batOut.required_discharge_current_a ?? '—')} A
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-xs text-slate-500">BMS Charge max / PV</div>
                                        <div className="text-base font-bold text-slate-900">
                                            {String(batOut.bms_max_charge_current_a ?? '—')} A / {String(batOut.estimated_pv_charge_current_a ?? '—')} A
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        )}
                        <IssuePanel run={batteryRun} />
                    </div>
                </div>
            )}

            {/* TAB 3: INVERTER & COMPATIBILITY */}
            {tab === 'compatibility' && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="p-5">
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <ShieldAlert className="h-4 w-4 text-amber-500" />
                            Vérification Strings / Onduleur / BMS (IEC 62548)
                        </h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                compForm.post(routeUrl('projects.buildings.solar.compatibility.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-4"
                        >
                            <SelectField
                                label="Panneau PV"
                                required
                                value={compForm.data.panel_id}
                                onChange={(e) => compForm.setData('panel_id', e.target.value)}
                            >
                                {panels.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.manufacturer} {p.model} (Voc {String(p.specs_json.voc_v ?? '?')}V)
                                    </option>
                                ))}
                            </SelectField>
                            <SelectField
                                label="Onduleur"
                                required
                                value={compForm.data.inverter_id}
                                onChange={(e) => compForm.setData('inverter_id', e.target.value)}
                            >
                                {inverters.map((i) => (
                                    <option key={i.id} value={i.id}>
                                        {i.manufacturer} {i.model} (Vdc max {String(i.specs_json.max_dc_voltage_v ?? '?')}V)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid gap-3 sm:grid-cols-3">
                                <InputField
                                    label="Panneaux / string (Ns)"
                                    type="number"
                                    required
                                    value={compForm.data.panels_per_string}
                                    onChange={(e) => compForm.setData('panels_per_string', e.target.value)}
                                />
                                <InputField
                                    label="Strings / MPPT (Np)"
                                    type="number"
                                    required
                                    value={compForm.data.strings_per_mppt}
                                    onChange={(e) => compForm.setData('strings_per_mppt', e.target.value)}
                                />
                                <InputField
                                    label="MPPT utilisés"
                                    type="number"
                                    required
                                    value={compForm.data.used_mppt_count}
                                    onChange={(e) => compForm.setData('used_mppt_count', e.target.value)}
                                />
                            </div>
                            <Button type="submit" variant="accent" disabled={compForm.processing} className="w-full">
                                Lancer le moteur de compatibilité
                            </Button>
                        </form>
                    </Card>

                    <div className="space-y-5">
                        {compatibilityRun && Object.keys(compOut).length > 0 && (
                            <Card className="p-5">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-semibold text-slate-900">
                                        Verdict de compatibilité (v{compatibilityRun.version_number})
                                    </h3>
                                    <Badge tone={compOut.is_compatible ? 'emerald' : 'rose'}>
                                        {compOut.is_compatible ? 'COMPATIBLE' : 'INCOMPATIBLE'}
                                    </Badge>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-3 text-xs tabular-nums">
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-slate-500">Voc string à froid ({String(compOut.t_min_c ?? '?')} °C)</div>
                                        <div className="mt-1 font-mono text-base font-bold text-slate-900">
                                            {String(compOut.voc_cold_string_v ?? '—')} V
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                            Ns recommandé : {String(compOut.recommended_ns_min ?? '?')} à {String(compOut.recommended_ns_max ?? '?')}
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-slate-500">Vmpp à chaud (Tcell {String(compOut.t_cell_max_c ?? '?')} °C)</div>
                                        <div className="mt-1 font-mono text-base font-bold text-slate-900">
                                            {String(compOut.vmpp_hot_string_v ?? '—')} V
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                            Vmpp froid : {String(compOut.vmpp_cold_string_v ?? '—')} V
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-slate-500">Courants par MPPT</div>
                                        <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                                            Impp {String(compOut.impp_per_mppt_a ?? '—')} A · 1.25×Isc {String(compOut.isc_design_per_mppt_a ?? '—')} A
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <div className="text-slate-500">Champ total & Ratio DC/AC</div>
                                        <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                                            {String(compOut.total_pv_kwp ?? '—')} kWc ({String(compOut.total_panels ?? 0)} pan.) · DC/AC {String(compOut.dc_ac_ratio ?? '—')}
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        )}
                        <IssuePanel run={compatibilityRun} />
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
