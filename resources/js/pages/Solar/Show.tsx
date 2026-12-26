import React, { useState } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { BatteryCharging, Chip as Cpu, SettingsAdjust as Sliders, Light as Sun, ChartLineSmooth as TrendingUp } from '@carbon/icons-react';
import AppLayout from '@/layouts/AppLayout';
import { TERMS, describeOption } from '@/lib/glossary';
import {
    AlertBanner,
    Button,
    Card,
    CheckboxField,
    InputField,
    KpiCard,
    SelectField,
    Tabs,
} from '@/components/ui/Primitives';
import { IssuePanel } from '@/components/domain/IssuePanel';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import { FinancialSummary, type FinancialOutputs } from '@/components/domain/FinancialSummary';
import type { Building, CalculationRun, EquipmentItem, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import {
    Cartouche,
    CartoucheCell,
    CartoucheFigure,
    DimensionLine,
    EnergyFlowDiagram,
    LoadProfile,
    StudyIndex,
} from '@/components/domain/Planche';

interface SolarShowProps {
    project: Project;
    building: Building;
    /** HSP de dimensionnement : mois le plus faible s'il est connu, sinon la valeur du projet. */
    sizingSolar: { hsp: number | null; source: string | null };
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
    financialRun?: CalculationRun | null;
    financialDefaults?: FinancialDefaults;
}

/** Valeur proposée quand la fiche de la batterie n'indique pas son rendement. */
const DEFAULT_BATTERY_EFFICIENCY = '94';

/** Rendement aller-retour de la fiche (mêmes clés que EquipmentItem::batteryEfficiencyPct). */
function batteryEfficiency(battery: EquipmentItem | undefined): string | null {
    const value = Number(battery?.specs_json?.round_trip_efficiency_pct ?? battery?.specs_json?.efficiency_pct);
    return value > 0 && value <= 100 ? String(value) : null;
}

interface FinancialDefaults {
    daily_consumption_wh: number | null;
    annual_pv_production_kwh: number | null;
    solar_coverage_pct: number;
    investment_cost_usd: number | null;
    quotation_reference: string | null;
    inverter_replacement_cost_usd: number | null;
    battery_replacement_cost_usd: number | null;
    grid_availability_hours_per_day: number;
    exchange_rate_usd_cdf: number;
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
    financialRun = null,
    financialDefaults,
    sizingSolar,
}: SolarShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const canRun = hasPermission(auth.user?.permissions, 'studies.run');

    const validTabs = ['pv', 'battery', 'controller', 'compatibility', 'financial'];
    const [activeTab, setActiveTab] = useState<string>(validTabs.includes(initialTab) ? initialTab : 'pv');

    const pvForm = useForm({
        panel_id: panels[0]?.id ? String(panels[0].id) : '',
        hsp_hours_per_day: sizingSolar.hsp !== null ? String(sizingSolar.hsp) : '',
        solar_data_source: sizingSolar.source ?? '',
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
        round_trip_efficiency_pct: batteryEfficiency(batteries[0]) ?? DEFAULT_BATTERY_EFFICIENCY,
        autonomy_energy_fraction: '1',
    });

    const sheetEfficiency = batteryEfficiency(batteries.find((b) => String(b.id) === batForm.data.battery_id));
    /** Propose le rendement de la fiche choisie, sans toucher une valeur saisie à la main. */
    const changeBattery = (id: string) => {
        const proposed = sheetEfficiency ?? DEFAULT_BATTERY_EFFICIENCY;
        const next = batteryEfficiency(batteries.find((b) => String(b.id) === id)) ?? DEFAULT_BATTERY_EFFICIENCY;
        batForm.setData((x) => ({ ...x, battery_id: id, round_trip_efficiency_pct: x.round_trip_efficiency_pct === proposed ? next : x.round_trip_efficiency_pct }));
    };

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

    const finInputs = (financialRun?.inputs_json ?? {}) as Record<string, unknown>;
    const finValue = (key: string, fallback: unknown = ''): string => {
        const v = finInputs[key] ?? fallback;
        return v === null || v === undefined ? '' : String(v);
    };
    const finForm = useForm({
        price_currency: 'USD',
        investment_cost_usd: finValue('investment_cost', financialDefaults?.investment_cost_usd),
        grid_tariff_per_kwh: finValue('grid_tariff_per_kwh'),
        grid_availability_hours_per_day: finValue('grid_availability_hours_per_day', financialDefaults?.grid_availability_hours_per_day ?? 24),
        has_generator: Boolean(finInputs.has_generator ?? false),
        fuel_price_per_liter: finValue('fuel_price_per_liter'),
        generator_kwh_per_liter: finValue('generator_kwh_per_liter', 3),
        annual_maintenance_cost_usd: finValue('annual_maintenance_cost', 0),
        energy_price_escalation_pct: finValue('energy_price_escalation_pct', 5),
        discount_rate_pct: finValue('discount_rate_pct', 10),
        analysis_years: finValue('analysis_years', 25),
        inverter_replacement_cost_usd: finValue('inverter_replacement_cost', financialDefaults?.inverter_replacement_cost_usd),
        inverter_lifetime_years: finValue('inverter_lifetime_years', 10),
        battery_replacement_cost_usd: finValue('battery_replacement_cost', financialDefaults?.battery_replacement_cost_usd),
        battery_lifetime_years: finValue('battery_lifetime_years', 10),
        grid_emission_kg_per_kwh: finValue('grid_emission_kg_per_kwh'),
    });

    const pvOut = (pvRun?.outputs_json ?? {}) as Record<string, unknown>;
    const batOut = (batteryRun?.outputs_json ?? {}) as Record<string, unknown>;
    const ctrlOut = (chargeControllerRun?.outputs_json ?? {}) as Record<string, unknown>;
    const compOut = (compatibilityRun?.outputs_json ?? {}) as Record<string, unknown>;
    const energyOut = (energyRun?.outputs_json ?? {}) as Record<string, unknown>;

    // Données du schéma et du cartouche : uniquement des sorties de runs existants (aucune valeur inventée).
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const pvIn = (pvRun?.inputs_json ?? {}) as Record<string, unknown>;
    const compIn = (compatibilityRun?.inputs_json ?? {}) as Record<string, unknown>;
    const layout =
        num(compIn.panels_per_string) && num(compIn.strings_per_mppt) && num(compIn.used_mppt_count)
            ? `Chaînes ${String(compIn.panels_per_string)}×${String(compIn.strings_per_mppt)} · ${String(compIn.used_mppt_count)} MPPT`
            : null;
    // Onduleur réellement testé : référencé par le run de compatibilité (parent_run_ids_json), lu dans le catalogue.
    const testedInverterId = compatibilityRun?.parent_run_ids_json?.inverter_equipment_id ?? null;
    const testedInverter = testedInverterId ? (inverters.find((i) => i.id === testedInverterId) ?? null) : null;
    const invSpecs = (testedInverter?.specs_json ?? {}) as Record<string, unknown>;
    const invRatedW = num(invSpecs.rated_power_w);
    const invSurgeW = num(invSpecs.surge_power_w);
    const hourly = Array.isArray(energyOut.hourly_profile_w) ? (energyOut.hourly_profile_w as unknown[]).map((v) => Number(v) || 0) : null;
    const runs = [energyRun, pvRun, batteryRun, chargeControllerRun, compatibilityRun, financialRun].filter(
        (r): r is CalculationRun => Boolean(r),
    );
    const latestRun = runs.reduce<CalculationRun | null>((acc, r) => (!acc || r.created_at > acc.created_at ? r : acc), null);

    return (
        <AppLayout
            title={`Dimensionnement Solaire — ${building.code}`}
            subtitle={`${project.reference} · Champ PV, Batteries/BMS, Régulateur MPPT/PWM & Compatibilité Onduleur`}
        >
            <Head title={`Solaire — ${building.code}`} />

            <ProjectContextBar project={project} building={building} activeStep="solar" />

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_288px]">
                <div className="min-w-0">
                    <section aria-labelledby="planche-title" className="mb-6">
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                            <h2 id="planche-title" className="mono-label">
                                Planche · schéma de principe {building.code}
                            </h2>
                            <span className="mono-label text-muted">Valeurs issues des derniers runs</span>
                        </div>
                        <EnergyFlowDiagram
                            data={{
                                pv: num(pvOut.installed_pv_kwp)
                                    ? { kwp: num(pvOut.installed_pv_kwp)!, panelCount: num(pvOut.panel_count), panelWp: num(pvIn.panel_power_wp) }
                                    : null,
                                inverter: compatibilityRun
                                    ? {
                                          label: testedInverter
                                              ? `${testedInverter.manufacturer} ${testedInverter.model.split(" ")[0]}`
                                              : compOut.is_compatible
                                                ? 'Compatibilité vérifiée'
                                                : 'Compatibilité à revoir',
                                          details: [
                                              ...(invRatedW !== null
                                                  ? [`${formatNumber(invRatedW, 0)} W${invSurgeW !== null ? ` · crête ${formatNumber(invSurgeW, 0)} W` : ''}`]
                                                  : []),
                                              ...(layout ? [layout] : []),
                                              ...(num(compOut.dc_ac_ratio) !== null ? [`DC/AC ${formatNumber(num(compOut.dc_ac_ratio)!, 2)}`] : []),
                                          ],
                                      }
                                    : null,
                                battery: num(batOut.installed_energy_kwh)
                                    ? { kwh: num(batOut.installed_energy_kwh)!, modules: num(batOut.total_modules), busV: num(batOut.bus_voltage_v) }
                                    : null,
                                load: num(energyOut.daily_energy_kwh)
                                    ? { dailyKwh: num(energyOut.daily_energy_kwh)!, peakW: num(energyOut.peak_startup_power_w) }
                                    : null,
                            }}
                        />
                        <div className="grid gap-4 border-x border-b border-border bg-surface p-4 md:grid-cols-2">
                            <DimensionLine label="Champ PV" tone="pv" installed={num(pvOut.installed_pv_kwp)} required={num(pvOut.required_pv_kwp)} unit="kWc" />
                            <DimensionLine
                                label="Stockage utile"
                                tone="storage"
                                installed={num(batOut.installed_usable_kwh)}
                                required={num(batOut.usable_energy_needed_kwh)}
                                unit="kWh"
                            />
                            <DimensionLine
                                label="Crête onduleur / pointe de démarrage"
                                tone="load"
                                installed={invSurgeW}
                                required={num(energyOut.peak_startup_power_w)}
                                unit="W"
                                decimals={0}
                            />
                            <div>
                                <div className="mono-label mb-1">Profil de charge 24 h</div>
                                <LoadProfile hourlyW={hourly} height={110} />
                            </div>
                        </div>
                    </section>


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
                        { key: 'financial', label: '5. Rentabilité', icon: TrendingUp },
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
                                    <KpiCard label="Productible an" value={formatNumber(pvOut.estimated_annual_production_kwh as number, 0)} unit="kWh/an" sublabel={`${formatNumber(pvOut.estimated_daily_production_kwh as number, 1)} kWh/j${pvOut.monthly_production_kwh ? ' le mois le plus faible' : ''}`} tone="success" />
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
                                <SelectField label="Modèle batterie (optionnel)" value={batForm.data.battery_id} onChange={(e) => changeBattery(e.target.value)} error={batForm.errors.battery_id}>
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
                                    <InputField label="Rendement A/R" unit="%" type="number" step="0.1" hint={sheetEfficiency ? `Fiche : ${sheetEfficiency.replace('.', ',')} %` : 'Non indiqué sur la fiche : valeur supposée'} required value={batForm.data.round_trip_efficiency_pct} onChange={(e) => batForm.setData('round_trip_efficiency_pct', e.target.value)} error={batForm.errors.round_trip_efficiency_pct} />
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
                                    <SelectField label="Technologie" hint={describeOption('controller_type', ctrlForm.data.controller_type)} value={ctrlForm.data.controller_type} onChange={(e) => ctrlForm.setData('controller_type', e.target.value)} error={ctrlForm.errors.controller_type}>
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
                {/* TAB 5: FINANCIAL ANALYSIS (ROI) */}
                {activeTab === 'financial' && (
                    <div className="mt-5 grid gap-6 lg:grid-cols-12">
                        <Card className="p-5 lg:col-span-5">
                            <h2 className="font-heading text-sm font-bold text-text">Rentabilité de l&apos;installation</h2>
                            <p className="mt-1 text-xs text-muted">
                                Consommation : {financialDefaults?.daily_consumption_wh ? `${formatNumber(financialDefaults.daily_consumption_wh / 1000, 2)} kWh/j (bilan énergétique)` : 'bilan énergétique manquant'}
                                {financialDefaults?.annual_pv_production_kwh ? ` · production PV ${formatNumber(financialDefaults.annual_pv_production_kwh, 0)} kWh/an` : ''}
                            </p>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    finForm.post(routeUrl('projects.buildings.solar.financial.run', [project.id, building.id]));
                                }}
                                className="mt-4 space-y-3"
                            >
                                <InputField
                                    label="Investissement TTC (pose comprise)"
                                    unit="USD"
                                    type="number"
                                    step="0.01"
                                    value={finForm.data.investment_cost_usd}
                                    onChange={(e) => finForm.setData('investment_cost_usd', e.target.value)}
                                    error={finForm.errors.investment_cost_usd}
                                    hint={financialDefaults?.quotation_reference ? `Repris du devis ${financialDefaults.quotation_reference}` : 'Aucun devis : saisissez le montant'}
                                />
                                <div className="grid grid-cols-2 gap-3">
                                    <SelectField label="Devise des prix saisis" value={finForm.data.price_currency} onChange={(e) => finForm.setData('price_currency', e.target.value)}>
                                        <option value="USD">USD</option>
                                        <option value="CDF">CDF (taux {formatNumber(financialDefaults?.exchange_rate_usd_cdf ?? 0, 0)})</option>
                                    </SelectField>
                                    <InputField label="Tarif du kWh réseau" unit={`${finForm.data.price_currency}/kWh`} type="number" step="0.0001" value={finForm.data.grid_tariff_per_kwh} onChange={(e) => finForm.setData('grid_tariff_per_kwh', e.target.value)} error={finForm.errors.grid_tariff_per_kwh} hint="Lire sur la facture du client" />
                                    <InputField label="Réseau disponible" unit="h/j" type="number" step="0.5" min={0} max={24} value={finForm.data.grid_availability_hours_per_day} onChange={(e) => finForm.setData('grid_availability_hours_per_day', e.target.value)} error={finForm.errors.grid_availability_hours_per_day} hint="24 h − heures de coupure" />
                                    <InputField label="Entretien annuel" unit="USD/an" type="number" step="1" value={finForm.data.annual_maintenance_cost_usd} onChange={(e) => finForm.setData('annual_maintenance_cost_usd', e.target.value)} error={finForm.errors.annual_maintenance_cost_usd} />
                                </div>
                                <CheckboxField
                                    label="Le client utilise un groupe électrogène pendant les coupures"
                                    checked={finForm.data.has_generator}
                                    onChange={(e) => finForm.setData('has_generator', e.target.checked)}
                                />
                                {finForm.data.has_generator && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <InputField label="Prix du gazole" unit={`${finForm.data.price_currency}/L`} type="number" step="0.01" required value={finForm.data.fuel_price_per_liter} onChange={(e) => finForm.setData('fuel_price_per_liter', e.target.value)} error={finForm.errors.fuel_price_per_liter} />
                                        <InputField label="Rendement du groupe" unit="kWh/L" type="number" step="0.1" value={finForm.data.generator_kwh_per_liter} onChange={(e) => finForm.setData('generator_kwh_per_liter', e.target.value)} error={finForm.errors.generator_kwh_per_liter} />
                                    </div>
                                )}
                                <div className="grid grid-cols-2 gap-3">
                                    <InputField label="Remplacement onduleur" unit="USD" type="number" step="1" value={finForm.data.inverter_replacement_cost_usd} onChange={(e) => finForm.setData('inverter_replacement_cost_usd', e.target.value)} error={finForm.errors.inverter_replacement_cost_usd} />
                                    <InputField label="Durée de vie onduleur" unit="ans" type="number" value={finForm.data.inverter_lifetime_years} onChange={(e) => finForm.setData('inverter_lifetime_years', e.target.value)} error={finForm.errors.inverter_lifetime_years} />
                                    <InputField label="Remplacement batteries" unit="USD" type="number" step="1" value={finForm.data.battery_replacement_cost_usd} onChange={(e) => finForm.setData('battery_replacement_cost_usd', e.target.value)} error={finForm.errors.battery_replacement_cost_usd} />
                                    <InputField label="Durée de vie batteries" unit="ans" type="number" value={finForm.data.battery_lifetime_years} onChange={(e) => finForm.setData('battery_lifetime_years', e.target.value)} error={finForm.errors.battery_lifetime_years} />
                                    <InputField label="Hausse annuelle énergie" unit="%" type="number" step="0.5" value={finForm.data.energy_price_escalation_pct} onChange={(e) => finForm.setData('energy_price_escalation_pct', e.target.value)} error={finForm.errors.energy_price_escalation_pct} />
                                    <InputField label="Taux d'actualisation" unit="%" type="number" step="0.5" value={finForm.data.discount_rate_pct} onChange={(e) => finForm.setData('discount_rate_pct', e.target.value)} error={finForm.errors.discount_rate_pct} />
                                    <InputField label="Durée d'analyse" unit="ans" type="number" min={1} max={40} value={finForm.data.analysis_years} onChange={(e) => finForm.setData('analysis_years', e.target.value)} error={finForm.errors.analysis_years} />
                                    <InputField label="Émission réseau (optionnel)" unit="kg/kWh" type="number" step="0.001" value={finForm.data.grid_emission_kg_per_kwh} onChange={(e) => finForm.setData('grid_emission_kg_per_kwh', e.target.value)} error={finForm.errors.grid_emission_kg_per_kwh} />
                                </div>
                                {canRun && (
                                    <Button type="submit" loading={finForm.processing} className="w-full">
                                        Calculer la rentabilité
                                    </Button>
                                )}
                            </form>
                        </Card>

                        <div className="space-y-4 lg:col-span-7">
                            {financialRun && Object.keys(financialRun.outputs_json ?? {}).length > 0 && (
                                <FinancialSummary
                                    outputs={financialRun.outputs_json as FinancialOutputs}
                                    rateUsdCdf={financialDefaults?.exchange_rate_usd_cdf}
                                />
                            )}
                            <IssuePanel run={financialRun} title="Diagnostics, hypothèses & formules — Rentabilité" />
                        </div>
                    </div>
                )}
                </div>

                <Cartouche
                    footer={
                        financialDefaults?.quotation_reference ? (
                            <div className="bg-primary px-4 py-3 text-primary-contrast">
                                <div className="font-mono text-[11px] tracking-wider uppercase">Devis {financialDefaults.quotation_reference}</div>
                                {financialDefaults.investment_cost_usd !== null && (
                                    <div className="font-heading text-2xl font-extrabold tabular-nums">
                                        {formatMoney(financialDefaults.investment_cost_usd, 'USD')}
                                    </div>
                                )}
                            </div>
                        ) : undefined
                    }
                >
                    <CartoucheCell label={`Projet · ${project.reference}`}>
                        <div className="text-sm font-bold">{building.code} — {building.name}</div>
                        <div className="text-xs text-muted">
                            {[project.client?.name, project.city].filter(Boolean).join(' · ') || project.name}
                        </div>
                    </CartoucheCell>
                    <CartoucheCell label="Index de l'étude">
                        <StudyIndex
                            entries={[
                                {
                                    key: 'energy',
                                    label: 'Bilan énergétique',
                                    status: energyRun?.status,
                                    href: routeUrl('projects.buildings.energy.show', { project: project.id, building: building.id }),
                                },
                                { key: 'pv', label: 'Champ PV', status: pvRun?.status, onSelect: () => setActiveTab('pv'), current: activeTab === 'pv' },
                                { key: 'battery', label: 'Batteries & BMS', status: batteryRun?.status, onSelect: () => setActiveTab('battery'), current: activeTab === 'battery' },
                                { key: 'controller', label: 'Régulateur', status: chargeControllerRun?.status, onSelect: () => setActiveTab('controller'), current: activeTab === 'controller' },
                                { key: 'compatibility', label: 'Compatibilité', status: compatibilityRun?.status, onSelect: () => setActiveTab('compatibility'), current: activeTab === 'compatibility' },
                                { key: 'financial', label: 'Rentabilité', status: financialRun?.status, onSelect: () => setActiveTab('financial'), current: activeTab === 'financial' },
                            ]}
                        />
                    </CartoucheCell>
                    <CartoucheFigure
                        label="Champ PV installé"
                        value={num(pvOut.installed_pv_kwp) !== null ? formatNumber(num(pvOut.installed_pv_kwp)!, 2) : null}
                        unit="kWc"
                        sub={num(pvOut.panel_count) ? `${formatNumber(num(pvOut.panel_count)!, 0)} panneaux` : null}
                    />
                    <CartoucheFigure
                        label="Stockage utile"
                        value={num(batOut.installed_usable_kwh) !== null ? formatNumber(num(batOut.installed_usable_kwh)!, 2) : null}
                        unit="kWh"
                        sub={num(batOut.installed_energy_kwh) ? `${formatNumber(num(batOut.installed_energy_kwh)!, 2)} kWh bruts` : null}
                    />
                    <CartoucheCell label="Révision">
                        {latestRun ? (
                            <div className="text-xs">
                                Run v{latestRun.version_number} · {formatDateTime(latestRun.created_at)}
                                <div className="font-mono text-muted">moteur {latestRun.engine_version}</div>
                            </div>
                        ) : (
                            <span className="text-xs text-muted">Aucun calcul enregistré</span>
                        )}
                    </CartoucheCell>
                </Cartouche>
            </div>
        </AppLayout>
    );
}
