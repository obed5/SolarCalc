import React from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { Activity, ArrowLeft, Play } from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    ComposedChart,
    Legend,
    Line,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import AppLayout from '@/layouts/AppLayout';
import IssuePanel from '@/components/domain/IssuePanel';
import { Button, Card, InputField, SelectField } from '@/components/ui/Primitives';
import type { Building, CalculationRun, Project } from '@/types';
import { routeUrl } from '@/lib/ziggy';

interface SimulationShowProps {
    project: Project;
    building: Building;
    energyRun: CalculationRun | null;
    pvRun: CalculationRun | null;
    batteryRun: CalculationRun | null;
    simulationRun: CalculationRun | null;
}

export default function SimulationShow({
    project,
    building,
    energyRun,
    pvRun,
    batteryRun,
    simulationRun,
}: SimulationShowProps) {
    const form = useForm({
        horizon: '24h' as '24h' | '8760h',
        initial_soc_pct: '70',
        has_grid_or_gen_backup: building.system_type !== 'off_grid',
    });

    const out = (simulationRun?.outputs_json ?? {}) as Record<string, unknown>;
    const series24h = (Array.isArray(out.hourly_series_24h) ? out.hourly_series_24h : []) as Array<Record<string, unknown>>;
    const monthly = (Array.isArray(out.monthly_summary) ? out.monthly_summary : []) as Array<Record<string, unknown>>;

    return (
        <AppLayout
            title={`Simulation énergétique horaire — ${building.code}`}
            subtitle={`${building.name} · PV : ${pvRun?.outputs_json?.installed_pv_kwp ?? '—'} kWc · Batterie : ${
                batteryRun?.outputs_json?.installed_energy_kwh ?? '—'
            } kWh · Charge : ${energyRun?.outputs_json?.daily_energy_kwh ?? '—'} kWh/j`}
            actions={
                <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                    <Button variant="secondary" size="sm">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Bâtiment
                    </Button>
                </Link>
            }
        >
            <Head title={`Simulation horaire — ${building.code}`} />

            <Card className="mb-6 p-4">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(routeUrl('projects.buildings.simulation.run', [project.id, building.id]));
                    }}
                    className="grid items-end gap-4 sm:grid-cols-4"
                >
                    <SelectField
                        label="Horizon de simulation"
                        value={form.data.horizon}
                        onChange={(e) => form.setData('horizon', e.target.value as '24h' | '8760h')}
                    >
                        <option value="24h">Journée type (24 heures)</option>
                        <option value="8760h">Année complète (8 760 heures)</option>
                    </SelectField>
                    <InputField
                        label="SOC initial batterie (%)"
                        type="number"
                        min={10}
                        max={100}
                        value={form.data.initial_soc_pct}
                        onChange={(e) => form.setData('initial_soc_pct', e.target.value)}
                    />
                    <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-700">
                        <input
                            type="checkbox"
                            checked={form.data.has_grid_or_gen_backup}
                            onChange={(e) => form.setData('has_grid_or_gen_backup', e.target.checked)}
                            className="rounded border-slate-300 text-amber-600"
                        />
                        Appoint réseau / groupe électrogène disponible
                    </label>
                    <Button type="submit" variant="accent" disabled={form.processing}>
                        <Play className="h-4 w-4" />
                        Lancer la simulation
                    </Button>
                </form>
            </Card>

            {simulationRun && Object.keys(out).length > 0 && (
                <>
                    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
                        <Card className="p-4">
                            <div className="text-xs text-slate-500">Production PV</div>
                            <div className="mt-1 text-lg font-bold text-amber-700 tabular-nums">
                                {String(out.total_pv_kwh ?? 0)} kWh
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="text-xs text-slate-500">Consommation totale</div>
                            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                                {String(out.total_load_kwh ?? 0)} kWh
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="text-xs text-slate-500">Taux d&apos;autonomie</div>
                            <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                                {String(out.autonomy_rate_pct ?? 0)} %
                            </div>
                            <div className="text-[11px] text-slate-400">
                                Autoconso : {String(out.self_consumption_pct ?? 0)} %
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="text-xs text-slate-500">SOC min observé</div>
                            <div className="mt-1 text-lg font-bold text-sky-700 tabular-nums">
                                {String(out.min_soc_observed_pct ?? 0)} %
                            </div>
                            <div className="text-[11px] text-slate-400">
                                Cycles éq. : {String(out.equivalent_cycles ?? 0)}
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="text-xs text-slate-500">ENS (Énergie non satisfaite)</div>
                            <div className="mt-1 text-lg font-bold text-rose-700 tabular-nums">
                                {String(out.ens_kwh ?? 0)} kWh
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {String(out.deficit_hours ?? 0)} h déficit · Appoint {String(out.backup_kwh ?? 0)} kWh
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="text-xs text-slate-500">Autonomie effective</div>
                            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                                {String(out.effective_autonomy_hours ?? 0)} h
                            </div>
                            <div className="text-[11px] text-slate-400">
                                Résidu bilan : {String(out.energy_balance_residual_wh ?? 0)} Wh
                            </div>
                        </Card>
                    </div>

                    {series24h.length > 0 && (
                        <Card className="mb-6 p-5">
                            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                                <Activity className="h-4 w-4 text-amber-500" />
                                Profil horaire 24 h : Production PV, Consommation & État de Charge Batterie (SOC %)
                            </h3>
                            <div className="h-72 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={series24h}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                        <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                                        <YAxis yAxisId="power" tick={{ fontSize: 11 }} unit=" W" />
                                        <YAxis yAxisId="soc" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                                        <Tooltip />
                                        <Legend />
                                        <Bar yAxisId="power" dataKey="pv_w" name="Production PV (W)" fill="#f59e0b" />
                                        <Bar yAxisId="power" dataKey="load_w" name="Consommation (W)" fill="#0284c7" />
                                        <Line yAxisId="soc" type="monotone" dataKey="soc_pct" name="SOC Batterie (%)" stroke="#10b981" strokeWidth={2.5} dot={false} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    )}

                    {monthly.length > 0 && (
                        <Card className="mb-6 p-5">
                            <h3 className="mb-4 text-sm font-semibold text-slate-900">
                                Synthèse mensuelle sur 8 760 h (kWh)
                            </h3>
                            <div className="h-64 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={monthly}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                        <YAxis tick={{ fontSize: 11 }} unit=" kWh" />
                                        <Tooltip />
                                        <Legend />
                                        <Bar dataKey="pv_kwh" name="PV (kWh)" fill="#f59e0b" />
                                        <Bar dataKey="load_kwh" name="Charge (kWh)" fill="#0284c7" />
                                        <Bar dataKey="ens_kwh" name="ENS (kWh)" fill="#e11d48" />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    )}
                </>
            )}

            <IssuePanel run={simulationRun} />
        </AppLayout>
    );
}
