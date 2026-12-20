import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Activity, ArrowLeft, Play } from '@/components/ui/icons';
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
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import {
    AlertBanner,
    Button,
    Card,
    CheckboxField,
    EmptyState,
    InputField,
    KpiCard,
    SelectField,
} from '@/components/ui/Primitives';
import { formatNumber, formatUnit } from '@/lib/format';
import type { Building, CalculationRun, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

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
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const form = useForm({
        horizon: '24h' as '24h' | '8760h',
        initial_soc_pct: '70',
        has_grid_or_gen_backup: building.system_type !== 'off_grid',
    });

    const out = (simulationRun?.outputs_json ?? {}) as Record<string, unknown>;
    const series24h = (Array.isArray(out.hourly_series_24h) ? out.hourly_series_24h : []) as Array<Record<string, unknown>>;
    const monthly = (Array.isArray(out.monthly_summary) ? out.monthly_summary : []) as Array<Record<string, unknown>>;

    const missingPrereqs: string[] = [];
    if (!energyRun) missingPrereqs.push('Bilan énergétique');
    if (!pvRun) missingPrereqs.push('Dimensionnement PV');
    if (!batteryRun && building.system_type !== 'on_grid') missingPrereqs.push('Parc batterie');

    const canRun = hasPermission(perms, 'studies.run');

    return (
        <AppLayout
            title={`Simulation énergétique horaire — ${building.code}`}
            subtitle={`${building.name} · PV : ${formatUnit(pvRun?.outputs_json?.installed_pv_kwp as number | undefined, 'kWc', 2)} · Batterie : ${formatUnit(
                batteryRun?.outputs_json?.installed_energy_kwh as number | undefined,
                'kWh',
                2
            )} · Charge : ${formatUnit(energyRun?.outputs_json?.daily_energy_kwh as number | undefined, 'kWh/j', 2)}`}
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

            <ProjectContextBar project={project} building={building} activeStep="simulation" />

            {missingPrereqs.length > 0 && (
                <AlertBanner tone="warning" title="Prérequis manquants pour une simulation complète" className="mb-5">
                    Veuillez d&apos;abord exécuter : <strong>{missingPrereqs.join(', ')}</strong>. Les résultats de simulation reposent sur ces bilans validés.
                </AlertBanner>
            )}

            <Card className="mb-6 p-4">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(routeUrl('projects.buildings.simulation.run', [project.id, building.id]));
                    }}
                    className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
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
                        error={form.errors.initial_soc_pct}
                    />
                    <div className="pb-1">
                        <CheckboxField
                            label="Appoint réseau / groupe électrogène"
                            checked={form.data.has_grid_or_gen_backup}
                            onChange={(e) => form.setData('has_grid_or_gen_backup', e.target.checked)}
                        />
                    </div>
                    {canRun ? (
                        <Button type="submit" variant="accent" loading={form.processing}>
                            <Play className="h-4 w-4" />
                            Lancer la simulation
                        </Button>
                    ) : (
                        <div className="text-xs text-muted">Lecture seule</div>
                    )}
                </form>
            </Card>

            {simulationRun && Object.keys(out).length > 0 ? (
                <>
                    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
                        <KpiCard
                            label="Production PV"
                            value={formatNumber(out.total_pv_kwh as number, 1)}
                            unit="kWh"
                            tone="accent"
                        />
                        <KpiCard
                            label="Consommation totale"
                            value={formatNumber(out.total_load_kwh as number, 1)}
                            unit="kWh"
                            tone="primary"
                        />
                        <KpiCard
                            label="Taux d'autonomie"
                            value={formatNumber(out.autonomy_rate_pct as number, 1)}
                            unit="%"
                            sublabel={`Autoconso : ${formatNumber(out.self_consumption_pct as number, 1)} %`}
                            tone="success"
                        />
                        <KpiCard
                            label="SOC min observé"
                            value={formatNumber(out.min_soc_observed_pct as number, 1)}
                            unit="%"
                            sublabel={`Cycles éq. : ${formatNumber(out.equivalent_cycles as number, 1)}`}
                            tone="info"
                        />
                        <KpiCard
                            label="ENS (Non satisfaite)"
                            value={formatNumber(out.ens_kwh as number, 2)}
                            unit="kWh"
                            sublabel={`${formatNumber(out.deficit_hours as number, 0)} h déficit · Appoint ${formatUnit(out.backup_kwh as number, 'kWh', 1)}`}
                            tone="danger"
                        />
                        <KpiCard
                            label="Autonomie effective"
                            value={formatNumber(out.effective_autonomy_hours as number, 1)}
                            unit="h"
                            sublabel={`Résidu : ${formatUnit(out.energy_balance_residual_wh as number, 'Wh', 2)}`}
                            tone="neutral"
                        />
                    </div>

                    {series24h.length > 0 && (
                        <Card className="mb-6 p-5" accentTop>
                            <h3 className="mb-4 flex items-center gap-2 font-heading text-sm font-semibold text-text">
                                <Activity className="h-4 w-4 text-accent" aria-hidden="true" />
                                Profil horaire 24 h : Production PV, Consommation & État de Charge Batterie (SOC %)
                            </h3>
                            <div className="h-72 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={series24h}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--brand-border)" />
                                        <XAxis dataKey="hour" tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} />
                                        <YAxis yAxisId="power" tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} unit=" W" />
                                        <YAxis yAxisId="soc" orientation="right" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--brand-energy-storage)' }} unit="%" />
                                        <Tooltip />
                                        <Legend />
                                        <Bar yAxisId="power" dataKey="pv_w" name="Production PV (W)" fill="var(--brand-energy-pv)" />
                                        <Bar yAxisId="power" dataKey="load_w" name="Consommation (W)" fill="var(--brand-energy-load)" />
                                        <Line yAxisId="soc" type="monotone" dataKey="soc_pct" name="SOC Batterie (%)" stroke="var(--brand-energy-storage)" strokeWidth={2.5} dot={false} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    )}

                    {monthly.length > 0 && (
                        <Card className="mb-6 p-5">
                            <h3 className="mb-4 font-heading text-sm font-semibold text-text">
                                Synthèse mensuelle sur 8 760 h (kWh)
                            </h3>
                            <div className="h-64 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={monthly}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--brand-border)" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} />
                                        <YAxis tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} unit=" kWh" />
                                        <Tooltip />
                                        <Legend />
                                        <Bar dataKey="pv_kwh" name="PV (kWh)" fill="var(--brand-energy-pv)" />
                                        <Bar dataKey="load_kwh" name="Charge (kWh)" fill="var(--brand-energy-load)" />
                                        <Bar dataKey="ens_kwh" name="ENS (kWh)" fill="var(--brand-danger)" />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    )}
                </>
            ) : (
                <div className="mb-6">
                    <EmptyState
                        icon={Activity}
                        title="Aucune simulation exécutée"
                        description="Choisissez un horizon (24 h ou 8 760 h) et lancez la simulation énergétique pour évaluer l'autonomie, l'ENS et l'état de charge batterie."
                    />
                </div>
            )}

            <IssuePanel run={simulationRun} />
        </AppLayout>
    );
}
