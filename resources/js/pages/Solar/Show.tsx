import React, { useState } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { BatteryCharging, Cpu, Sliders, Sun } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import {
    AlertBanner,
    Button,
    Card,
    InputField,
    KpiCard,
    SelectField,
    Tabs,
} from '@/components/ui/Primitives';
import { IssuePanel } from '@/components/domain/IssuePanel';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import type { Building, CalculationRun, EquipmentItem, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { formatNumber } from '@/lib/format';

interface SolarShowProps {
    project: Project;
    building: Building;
    initialTab?: string;
    energyRun: CalculationRun | null;
    pvRun: CalculationRun | null;
    batteryRun: CalculationRun | null;
    chargeControllerRun?: CalculationRun | null;
    compatibilityRun: CalculationRun | null;
    panels: EquipmentItem[];
    batteries: EquipmentItem[];
    mpptControllers?: EquipmentItem[];
    inverters: EquipmentItem[];
}

export default function SolarShow({
    project,
    building,
    initialTab = 'pv',
    energyRun,
    pvRun,
    batteryRun,
    chargeControllerRun = null,
    compatibilityRun,
    panels,
    batteries,
    mpptControllers = [],
    inverters,
}: SolarShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const canRun = hasPermission(auth.user?.permissions, 'studies.run');

    const validTabs = ['pv', 'battery', 'controller', 'compatibility'];
    const [activeTab, setActiveTab] = useState<string>(validTabs.includes(initialTab) ? initialTab : 'pv');

    const pvForm = useForm({
        panel_id: panels[0]?.id ? String(panels[0].id) : '',
        hsp_hours_per_day: project.site_hsp_annual !== null ? String(project.site_hsp_annual) : '',
        solar_data_source: project.solar_data_source ?? '',
        coverage_target_pct: '100',
        temperature_loss_pct: '8',
        shading_loss_pct: String(building.shading_loss_pct ?? 0),
        soiling_loss_pct: '3',
        dc_cable_loss_pct: '2',
        inverter_efficiency_pct: '95',
    });

    const batForm = useForm({
        battery_id: batteries[0]?.id ? String(batteries[0].id) : '',
        autonomy_days: '1.5',
        bus_voltage_v: '48',
        dod_pct: '80',
        round_trip_efficiency_pct: '94',
        autonomy_energy_fraction: '1',
    });

    const ctrlForm = useForm({
        controller_type: 'MPPT',
        panel_id: panels[0]?.id ? String(panels[0].id) : '',
        controller_id: mpptControllers[0]?.id ? String(mpptControllers[0].id) : '',
        battery_bus_voltage_v: '48',
        panels_per_string: '4',
        parallel_strings: '2',
        safety_factor: '1.25',
    });

    const compatForm = useForm({
        panel_id: panels[0]?.id ? String(panels[0].id) : '',
        inverter_id: inverters[0]?.id ? String(inverters[0].id) : '',
        panels_per_string: '8',
        strings_per_mppt: '1',
        used_mppt_count: '2',
    });

    const pvOut = (pvRun?.outputs_json ?? {}) as Record<string, unknown>;
    const batOut = (batteryRun?.outputs_json ?? {}) as Record<string, unknown>;
    const ctrlOut = (chargeControllerRun?.outputs_json ?? {}) as Record<string, unknown>;
    const compOut = (compatibilityRun?.outputs_json ?? {}) as Record<string, unknown>;

    return (
        <AppLayout
            title={`Dimensionnement Solaire — ${building.code}`}
            subtitle={`${project.reference} · Champ PV, Batteries/BMS, Régulateur MPPT/PWM & Compatibilité Onduleur`}
        >
            <Head title={`Solaire — ${building.code}`} />

            <ProjectContextBar project={project} building={building} activeStep="solar" />

            {!energyRun && (
                <AlertBanner tone="warning" title="Bilan énergétique manquant" className="mb-4">
                    Exécutez d&apos;abord l&apos;étape 1 (Bilan énergétique) pour alimenter automatiquement la consommation quotidienne du bâtiment.
                </AlertBanner>
            )}

            <Tabs
                activeKey={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { key: 'pv', label: '1. Champ PV', icon: Sun },
                    { key: 'battery', label: '2. Batteries & BMS', icon: BatteryCharging },
                    { key: 'controller', label: '3. Régulateur MPPT / PWM', icon: Sliders },
                    { key: 'compatibility', label: '4. Onduleur & Compatibilité', icon: Cpu },
                ]}
            />

            {/* TAB 1: PV SIZING */}
            {activeTab === 'pv' && (
                <div className="mt-5 grid gap-6 lg:grid-cols-12">
                    <Card className="p-5 lg:col-span-5">
                        <h2 className="font-heading text-sm font-bold text-text">Paramètres champ photovoltaïque</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                pvForm.post(routeUrl('projects.buildings.solar.pv.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-3"
                        >
                            <SelectField
                                label="Panneau PV (catalogue sourcé)"
                                required
                                value={pvForm.data.panel_id}
                                onChange={(e) => pvForm.setData('panel_id', e.target.value)}
                                error={pvForm.errors.panel_id}
                            >
                                {panels.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.manufacturer} {p.model} ({String(p.specs_json?.power_wp ?? '?')} Wc)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid grid-cols-2 gap-3">
                                <InputField label="HSP du site" unit="h/j" type="number" step="0.01" value={pvForm.data.hsp_hours_per_day} onChange={(e) => pvForm.setData('hsp_hours_per_day', e.target.value)} error={pvForm.errors.hsp_hours_per_day} />
                                <InputField label="Couverture cible" unit="%" type="number" value={pvForm.data.coverage_target_pct} onChange={(e) => pvForm.setData('coverage_target_pct', e.target.value)} error={pvForm.errors.coverage_target_pct} />
                                <InputField label="Pertes température" unit="%" type="number" step="0.5" value={pvForm.data.temperature_loss_pct} onChange={(e) => pvForm.setData('temperature_loss_pct', e.target.value)} error={pvForm.errors.temperature_loss_pct} />
                                <InputField label="Pertes ombrage" unit="%" type="number" step="0.5" value={pvForm.data.shading_loss_pct} onChange={(e) => pvForm.setData('shading_loss_pct', e.target.value)} error={pvForm.errors.shading_loss_pct} />
                                <InputField label="Pertes salissure" unit="%" type="number" step="0.5" value={pvForm.data.soiling_loss_pct} onChange={(e) => pvForm.setData('soiling_loss_pct', e.target.value)} error={pvForm.errors.soiling_loss_pct} />
                                <InputField label="Pertes câbles DC" unit="%" type="number" step="0.5" value={pvForm.data.dc_cable_loss_pct} onChange={(e) => pvForm.setData('dc_cable_loss_pct', e.target.value)} error={pvForm.errors.dc_cable_loss_pct} />
                                <InputField label="Rend. onduleur" unit="%" type="number" step="0.5" value={pvForm.data.inverter_efficiency_pct} onChange={(e) => pvForm.setData('inverter_efficiency_pct', e.target.value)} error={pvForm.errors.inverter_efficiency_pct} />
                            </div>
                            <InputField label="Source irradiance (traçabilité)" value={pvForm.data.solar_data_source} onChange={(e) => pvForm.setData('solar_data_source', e.target.value)} error={pvForm.errors.solar_data_source} />
                            {canRun && (
                                <Button type="submit" loading={pvForm.processing} className="w-full">
                                    Calculer le champ PV
                                </Button>
                            )}
                        </form>
                    </Card>

                    <div className="space-y-4 lg:col-span-7">
                        {pvRun && (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <KpiCard label="PV installé" value={formatNumber(pvOut.installed_pv_kwp as number, 2)} unit="kWc" sublabel={`${formatNumber(pvOut.panel_count as number, 0)} panneaux`} tone="accent" />
                                <KpiCard label="PR composite" value={formatNumber(pvOut.performance_ratio as number, 3)} tone="primary" />
                                <KpiCard label="Productible an" value={formatNumber(pvOut.estimated_annual_production_kwh as number, 0)} unit="kWh/an" sublabel={`${formatNumber(pvOut.estimated_daily_production_kwh as number, 1)} kWh/j`} tone="success" />
                                <KpiCard label="Surface requise" value={formatNumber(pvOut.required_area_m2 as number, 1)} unit="m²" sublabel={pvOut.total_weight_kg ? `${formatNumber(pvOut.total_weight_kg as number, 0)} kg` : undefined} tone="info" />
                            </div>
                        )}
                        <IssuePanel run={pvRun} title="Diagnostics, hypothèses & formules — Champ PV" />
                    </div>
                </div>
            )}

            {/* TAB 2: BATTERY SIZING */}
            {activeTab === 'battery' && (
                <div className="mt-5 grid gap-6 lg:grid-cols-12">
                    <Card className="p-5 lg:col-span-5">
                        <h2 className="font-heading text-sm font-bold text-text">Paramètres parc batteries &amp; BMS</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                batForm.post(routeUrl('projects.buildings.solar.battery.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-3"
                        >
                            <SelectField label="Modèle batterie (optionnel)" value={batForm.data.battery_id} onChange={(e) => batForm.setData('battery_id', e.target.value)} error={batForm.errors.battery_id}>
                                <option value="">Calcul théorique sans modèle</option>
                                {batteries.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.manufacturer} {b.model} ({String(b.specs_json?.nominal_voltage_v ?? '?')} V / {String(b.specs_json?.capacity_ah ?? '?')} Ah)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid grid-cols-2 gap-3">
                                <InputField label="Autonomie souhaitée" unit="j" type="number" step="0.25" required value={batForm.data.autonomy_days} onChange={(e) => batForm.setData('autonomy_days', e.target.value)} error={batForm.errors.autonomy_days} />
                                <SelectField label="Tension bus DC" value={batForm.data.bus_voltage_v} onChange={(e) => batForm.setData('bus_voltage_v', e.target.value)} error={batForm.errors.bus_voltage_v}>
                                    {[12, 24, 48, 96, 192, 384, 400].map((v) => <option key={v} value={v}>{v} V</option>)}
                                </SelectField>
                                <InputField label="DoD max" unit="%" type="number" required value={batForm.data.dod_pct} onChange={(e) => batForm.setData('dod_pct', e.target.value)} error={batForm.errors.dod_pct} />
                                <InputField label="Rendement A/R" unit="%" type="number" required value={batForm.data.round_trip_efficiency_pct} onChange={(e) => batForm.setData('round_trip_efficiency_pct', e.target.value)} error={batForm.errors.round_trip_efficiency_pct} />
                                <InputField label="Part énergie secourue" type="number" step="0.05" min={0.1} max={1} value={batForm.data.autonomy_energy_fraction} onChange={(e) => batForm.setData('autonomy_energy_fraction', e.target.value)} error={batForm.errors.autonomy_energy_fraction} />
                            </div>
                            {canRun && (
                                <Button type="submit" loading={batForm.processing} className="w-full">
                                    Dimensionner le parc batteries
                                </Button>
                            )}
                        </form>
                    </Card>

                    <div className="space-y-4 lg:col-span-7">
                        {batteryRun && (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <KpiCard label="Capacité installée" value={formatNumber(batOut.installed_energy_kwh as number, 2)} unit="kWh" sublabel={`${formatNumber(batOut.installed_capacity_ah as number, 0)} Ah`} tone="success" />
                                <KpiCard label="Architecture S×P" value={batOut.total_modules ? `${String(batOut.series_count)}S × ${String(batOut.parallel_strings)}P` : 'Théorique'} sublabel={batOut.total_modules ? `${String(batOut.total_modules)} module(s)` : undefined} tone="primary" />
                                <KpiCard label="Autonomie réelle" value={formatNumber(batOut.actual_autonomy_days as number, 2)} unit="jours" tone="info" />
                                <KpiCard label="Décharge req. / BMS" value={formatNumber(batOut.required_discharge_current_a as number, 1)} unit="A" sublabel={batOut.bms_max_discharge_current_a ? `Max BMS : ${formatNumber(batOut.bms_max_discharge_current_a as number, 0)} A` : undefined} tone="accent" />
                            </div>
                        )}
                        <IssuePanel run={batteryRun} title="Diagnostics, hypothèses & formules — Batteries & BMS" />
                    </div>
                </div>
            )}

            {/* TAB 3: CHARGE CONTROLLER (MPPT / PWM) */}
            {activeTab === 'controller' && (
                <div className="mt-5 grid gap-6 lg:grid-cols-12">
                    <Card className="p-5 lg:col-span-5">
                        <h2 className="font-heading text-sm font-bold text-text">Dimensionnement Régulateur MPPT / PWM</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                ctrlForm.post(routeUrl('projects.buildings.solar.charge-controller.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-3"
                        >
                            <div className="grid grid-cols-2 gap-3">
                                <SelectField label="Technologie" value={ctrlForm.data.controller_type} onChange={(e) => ctrlForm.setData('controller_type', e.target.value)} error={ctrlForm.errors.controller_type}>
                                    <option value="MPPT">MPPT</option>
                                    <option value="PWM">PWM</option>
                                </SelectField>
                                <SelectField label="Tension parc batteries" value={ctrlForm.data.battery_bus_voltage_v} onChange={(e) => ctrlForm.setData('battery_bus_voltage_v', e.target.value)} error={ctrlForm.errors.battery_bus_voltage_v}>
                                    <option value="12">12 V</option>
                                    <option value="24">24 V</option>
                                    <option value="48">48 V</option>
                                    <option value="96">96 V</option>
                                </SelectField>
                            </div>
                            <SelectField label="Panneau PV" required value={ctrlForm.data.panel_id} onChange={(e) => ctrlForm.setData('panel_id', e.target.value)} error={ctrlForm.errors.panel_id}>
                                {panels.map((p) => (
                                    <option key={p.id} value={p.id}>{p.manufacturer} {p.model} ({String(p.specs_json?.power_wp ?? '?')} Wc)</option>
                                ))}
                            </SelectField>
                            <SelectField label="Régulateur catalogue (optionnel)" value={ctrlForm.data.controller_id} onChange={(e) => ctrlForm.setData('controller_id', e.target.value)} error={ctrlForm.errors.controller_id}>
                                <option value="">Dimensionnement libre sans modèle</option>
                                {mpptControllers.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.manufacturer} {c.model} ({String(c.specs_json?.max_dc_voltage_v ?? '?')} V / {String(c.specs_json?.max_charge_current_a ?? '?')} A)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid grid-cols-3 gap-2">
                                <InputField label="Panneaux série (Ns)" type="number" min={1} required value={ctrlForm.data.panels_per_string} onChange={(e) => ctrlForm.setData('panels_per_string', e.target.value)} error={ctrlForm.errors.panels_per_string} />
                                <InputField label="Chaînes // (Np)" type="number" min={1} required value={ctrlForm.data.parallel_strings} onChange={(e) => ctrlForm.setData('parallel_strings', e.target.value)} error={ctrlForm.errors.parallel_strings} />
                                <InputField label="Coeff. séc." type="number" step="0.05" value={ctrlForm.data.safety_factor} onChange={(e) => ctrlForm.setData('safety_factor', e.target.value)} error={ctrlForm.errors.safety_factor} />
                            </div>
                            {canRun && (
                                <Button type="submit" loading={ctrlForm.processing} className="w-full">
                                    Calculer le régulateur
                                </Button>
                            )}
                        </form>
                    </Card>

                    <div className="space-y-4 lg:col-span-7">
                        {chargeControllerRun && (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <KpiCard label="Verdict" value={ctrlOut.is_compatible ? 'COMPATIBLE' : 'INCOMPATIBLE'} tone={ctrlOut.is_compatible ? 'success' : 'danger'} />
                                <KpiCard label="Courant requis" value={formatNumber(ctrlOut.required_charge_current_a as number, 1)} unit="A" sublabel={ctrlOut.recommended_min_rating_a ? `Calibre ≥ ${String(ctrlOut.recommended_min_rating_a)} A` : undefined} tone="accent" />
                                <KpiCard label="Voc à froid" value={formatNumber(ctrlOut.voc_cold_string_v as number, 1)} unit="V" tone="primary" />
                                <KpiCard label="Unités requises" value={formatNumber(ctrlOut.controllers_required as number, 0)} sublabel={String(ctrlOut.controller_type ?? '')} tone="info" />
                            </div>
                        )}
                        <IssuePanel run={chargeControllerRun} title="Diagnostics, hypothèses & formules — Régulateur MPPT / PWM" />
                    </div>
                </div>
            )}

            {/* TAB 4: INVERTER & STRING COMPATIBILITY */}
            {activeTab === 'compatibility' && (
                <div className="mt-5 grid gap-6 lg:grid-cols-12">
                    <Card className="p-5 lg:col-span-5">
                        <h2 className="font-heading text-sm font-bold text-text">Compatibilité Strings / Onduleur / BMS</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                compatForm.post(routeUrl('projects.buildings.solar.compatibility.run', [project.id, building.id]));
                            }}
                            className="mt-4 space-y-3"
                        >
                            <SelectField label="Panneau PV" required value={compatForm.data.panel_id} onChange={(e) => compatForm.setData('panel_id', e.target.value)} error={compatForm.errors.panel_id}>
                                {panels.map((p) => (
                                    <option key={p.id} value={p.id}>{p.manufacturer} {p.model}</option>
                                ))}
                            </SelectField>
                            <SelectField label="Onduleur" required value={compatForm.data.inverter_id} onChange={(e) => compatForm.setData('inverter_id', e.target.value)} error={compatForm.errors.inverter_id}>
                                {inverters.map((inv) => (
                                    <option key={inv.id} value={inv.id}>
                                        {inv.manufacturer} {inv.model} ({formatNumber((inv.specs_json?.rated_power_w as number) / 1000, 1)} kW)
                                    </option>
                                ))}
                            </SelectField>
                            <div className="grid grid-cols-3 gap-2">
                                <InputField label="Panneaux/string" type="number" min={1} required value={compatForm.data.panels_per_string} onChange={(e) => compatForm.setData('panels_per_string', e.target.value)} error={compatForm.errors.panels_per_string} />
                                <InputField label="Strings/MPPT" type="number" min={1} required value={compatForm.data.strings_per_mppt} onChange={(e) => compatForm.setData('strings_per_mppt', e.target.value)} error={compatForm.errors.strings_per_mppt} />
                                <InputField label="MPPT utilisés" type="number" min={1} required value={compatForm.data.used_mppt_count} onChange={(e) => compatForm.setData('used_mppt_count', e.target.value)} error={compatForm.errors.used_mppt_count} />
                            </div>
                            {canRun && (
                                <Button type="submit" loading={compatForm.processing} className="w-full">
                                    Vérifier la compatibilité IEC 62548
                                </Button>
                            )}
                        </form>
                    </Card>

                    <div className="space-y-4 lg:col-span-7">
                        {compatibilityRun && (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <KpiCard label="Verdict global" value={compOut.is_compatible ? 'COMPATIBLE' : 'NON COMPATIBLE'} tone={compOut.is_compatible ? 'success' : 'danger'} />
                                <KpiCard label="Voc à froid" value={formatNumber(compOut.voc_cold_string_v as number, 1)} unit="V" sublabel={`Plage Ns : ${String(compOut.recommended_ns_min)}–${String(compOut.recommended_ns_max)}`} tone="accent" />
                                <KpiCard label="Vmpp à chaud" value={formatNumber(compOut.vmpp_hot_string_v as number, 1)} unit="V" tone="primary" />
                                <KpiCard label="Ratio DC / AC" value={formatNumber(compOut.dc_ac_ratio as number, 2)} sublabel={`${formatNumber(compOut.total_pv_kwp as number, 2)} kWc`} tone="info" />
                            </div>
                        )}
                        <IssuePanel run={compatibilityRun} title="Diagnostics, hypothèses & formules — Compatibilité IEC 62548" />
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
