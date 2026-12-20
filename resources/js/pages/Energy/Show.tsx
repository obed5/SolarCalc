import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    Calculator,
    Clock,
    Layers,
    Pencil,
    Plus,
    Trash2,
    Zap,
} from '@/components/ui/icons';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import AppLayout from '@/layouts/AppLayout';
import { ApplianceLibraryPicker } from '@/components/domain/ApplianceLibraryPicker';
import { TERMS, describeOption } from '@/lib/glossary';
import IssuePanel from '@/components/domain/IssuePanel';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    EmptyState,
    InputField,
    KpiCard,
    Modal,
    SelectField,
} from '@/components/ui/Primitives';
import {
    APPLIANCE_CATEGORY_LABELS,
    PRIORITY_META,
    RUN_STATUS_META,
    formatNumber,
    formatUnit,
} from '@/lib/format';
import type { Appliance, ApplianceTemplate, Building, CalculationRun, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface EnergyShowProps {
    project: Project;
    building: Building;
    appliances: Appliance[];
    applianceLibrary?: ApplianceTemplate[];
    currentRun: CalculationRun | null;
    history: Array<Pick<CalculationRun, 'id' | 'version_number' | 'status' | 'engine_version' | 'summary_metrics_json' | 'created_at'>>;
}

const empty24h = (): number[] => Array.from({ length: 24 }, () => 0);

export default function EnergyShow({ project, building, appliances, applianceLibrary = [], currentRun, history }: EnergyShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Appliance | null>(null);
    const [deleting, setDeleting] = useState<Appliance | null>(null);
    const [running, setRunning] = useState(false);
    const [pickedNote, setPickedNote] = useState<string | null>(null);
    const [globalSimultaneity, setGlobalSimultaneity] = useState('1.0');

    const form = useForm<{
        name: string;
        category: string;
        load_type: 'AC' | 'DC';
        rated_power_w: string;
        voltage_v: string;
        nominal_current_a: string;
        power_factor: string;
        startup_factor: string;
        quantity: string;
        daily_hours: string;
        usage_days_per_week: string;
        utilization_factor: string;
        simultaneity_factor: string;
        priority: Appliance['priority'];
        hourly_profile_json: number[] | null;
    }>({
        name: '',
        category: 'lighting',
        load_type: 'AC',
        rated_power_w: '100',
        voltage_v: String(building.nominal_voltage_v ?? 230),
        nominal_current_a: '',
        power_factor: '0.90',
        startup_factor: '1.0',
        quantity: '1',
        daily_hours: '6',
        usage_days_per_week: '7',
        utilization_factor: '1.0',
        simultaneity_factor: '1.0',
        priority: 'normal',
        hourly_profile_json: null,
    });

    const openCreate = () => {
        setEditing(null);
        setPickedNote(null);
        form.reset();
        form.setData('voltage_v', String(building.nominal_voltage_v ?? 230));
        form.clearErrors();
        setModalOpen(true);
    };

    /** Remplit le formulaire depuis un appareil type ; la quantité saisie est conservée. */
    const pickTemplate = (t: ApplianceTemplate) => {
        let profile: number[] | null = null;
        if (t.period !== 'all' && Number.isInteger(t.daily_hours) && t.daily_hours > 0) {
            // Heures actives à partir du début de la période (soir dès 18 h, journée dès 8 h).
            profile = empty24h();
            const start = t.period === 'night' ? 18 : 8;
            for (let i = 0; i < Math.min(t.daily_hours, 24); i++) profile[(start + i) % 24] = 1;
        }
        form.setData({
            ...form.data,
            name: t.name,
            category: t.category,
            load_type: t.load_type,
            rated_power_w: String(t.rated_power_w),
            power_factor: String(t.power_factor),
            startup_factor: String(t.startup_factor),
            daily_hours: String(t.daily_hours),
            utilization_factor: String(t.utilization_factor),
            priority: t.priority,
            voltage_v: t.load_type === 'DC' ? '' : form.data.voltage_v || String(building.nominal_voltage_v ?? 230),
            hourly_profile_json: profile,
        });
        setPickedNote(t.notes);
    };

    const openEdit = (a: Appliance) => {
        setEditing(a);
        form.setData({
            name: a.name,
            category: a.category,
            load_type: a.load_type,
            rated_power_w: String(a.rated_power_w),
            voltage_v: a.voltage_v != null ? String(a.voltage_v) : '',
            nominal_current_a: a.nominal_current_a != null ? String(a.nominal_current_a) : '',
            power_factor: String(a.power_factor),
            startup_factor: String(a.startup_factor),
            quantity: String(a.quantity),
            daily_hours: String(a.daily_hours),
            usage_days_per_week: String(a.usage_days_per_week ?? 7),
            utilization_factor: String(a.utilization_factor),
            simultaneity_factor: String(a.simultaneity_factor),
            priority: a.priority,
            hourly_profile_json: Array.isArray(a.hourly_profile_json) && a.hourly_profile_json.length === 24 ? a.hourly_profile_json : null,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const toggleHour = (h: number) => {
        const current = form.data.hourly_profile_json ? [...form.data.hourly_profile_json] : empty24h();
        current[h] = current[h] > 0 ? 0 : 1;
        const activeCount = current.filter((v) => v > 0).length;
        form.setData({
            ...form.data,
            hourly_profile_json: activeCount > 0 ? current : null,
            daily_hours: activeCount > 0 ? String(activeCount) : form.data.daily_hours,
        });
    };

    const applyPreset = (preset: 'night' | 'day' | 'office' | 'always' | 'clear') => {
        if (preset === 'clear') {
            form.setData('hourly_profile_json', null);
            return;
        }
        const profile = empty24h();
        for (let h = 0; h < 24; h++) {
            if (preset === 'night' && (h >= 18 || h < 6)) profile[h] = 1;
            if (preset === 'day' && h >= 7 && h < 18) profile[h] = 1;
            if (preset === 'office' && h >= 8 && h < 17) profile[h] = 1;
            if (preset === 'always') profile[h] = 1;
        }
        const activeCount = profile.filter((v) => v > 0).length;
        form.setData({
            ...form.data,
            hourly_profile_json: profile,
            daily_hours: String(activeCount),
        });
    };

    const submitAppliance = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(routeUrl('projects.buildings.energy.appliances.update', [project.id, building.id, editing.id]), {
                onSuccess: () => {
                    setModalOpen(false);
                    setEditing(null);
                },
            });
        } else {
            form.post(routeUrl('projects.buildings.energy.appliances.store', [project.id, building.id]), {
                onSuccess: () => {
                    setModalOpen(false);
                    form.reset();
                },
            });
        }
    };

    const runCalculation = () => {
        setRunning(true);
        const ks = Math.min(1, Math.max(0.1, Number(globalSimultaneity) || 1.0));
        router.post(
            routeUrl('projects.buildings.energy.run', [project.id, building.id]),
            { global_simultaneity_factor: ks },
            { onFinish: () => setRunning(false) }
        );
    };

    const confirmDeleteAppliance = () => {
        if (!deleting) return;
        router.delete(routeUrl('projects.buildings.energy.appliances.destroy', [project.id, building.id, deleting.id]), {
            onFinish: () => setDeleting(null),
        });
    };

    const out = (currentRun?.outputs_json ?? {}) as Record<string, unknown>;
    const hourlySeries = Array.isArray(out.hourly_profile_w)
        ? (out.hourly_profile_w as number[]).map((w, h) => ({
              hour: `${String(h).padStart(2, '0')}h`,
              powerW: w,
          }))
        : [];
    const categoryBreakdown = (out.category_breakdown && typeof out.category_breakdown === 'object'
        ? Object.entries(out.category_breakdown as Record<string, { daily_wh: number; share_pct: number; installed_power_w?: number }>)
        : []);

    const activeProfile = form.data.hourly_profile_json ?? empty24h();

    return (
        <AppLayout
            title={`Bilan énergétique — ${building.code}`}
            subtitle={`${building.name} · Projet ${project.reference}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                        <Button variant="secondary" size="sm">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Bâtiment
                        </Button>
                    </Link>
                    {hasPermission(perms, 'buildings.update') && (
                        <Button variant="secondary" size="sm" onClick={openCreate}>
                            <Plus className="h-4 w-4" />
                            Ajouter appareil
                        </Button>
                    )}
                    {hasPermission(perms, 'studies.run') && (
                        <div className="flex items-center gap-1.5">
                            <label className="sr-only" htmlFor="ks-global">
                                Facteur de simultanéité global
                            </label>
                            <input
                                id="ks-global"
                                type="number"
                                step="0.05"
                                min="0.1"
                                max="1"
                                value={globalSimultaneity}
                                onChange={(e) => setGlobalSimultaneity(e.target.value)}
                                title="Facteur de simultanéité global (ks)"
                                className="h-[34px] w-16 rounded border border-border-strong bg-surface px-2 font-mono text-xs text-text tabular-nums"
                            />
                            <Button variant="accent" size="sm" loading={running} onClick={runCalculation}>
                                <Calculator className="h-4 w-4" />
                                Exécuter le bilan
                            </Button>
                        </div>
                    )}
                </div>
            }
        >
            <Head title={`Bilan énergétique — ${building.code}`} />

            <ProjectContextBar project={project} building={building} activeStep="energy" />

            {currentRun && Object.keys(out).length > 0 && (
                <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    <KpiCard
                        label="Conso. quotidienne"
                        value={formatNumber(out.daily_energy_kwh as number, 2)}
                        unit="kWh/j"
                        sublabel={formatUnit(out.daily_energy_wh as number, 'Wh/j', 0)}
                        tone="primary"
                        icon={Zap}
                    />
                    <KpiCard
                        label="Mensuelle / Annuelle"
                        value={formatNumber(out.monthly_energy_kwh as number, 1)}
                        unit="kWh/m"
                        sublabel={formatUnit(out.annual_energy_kwh as number, 'kWh/an', 0)}
                        tone="neutral"
                    />
                    <KpiCard
                        label="Puissance appelée"
                        value={formatNumber(out.active_demand_power_w as number, 0)}
                        unit="W"
                        sublabel={`${formatUnit(out.apparent_demand_power_va as number, 'VA', 0)} · cos φ ${formatNumber(out.weighted_power_factor as number, 2)}`}
                        tone="accent"
                    />
                    <KpiCard
                        label="Pointe démarrage"
                        value={formatNumber(out.peak_startup_power_w as number, 0)}
                        unit="W"
                        sublabel={`Installée : ${formatUnit(out.installed_power_w as number, 'W', 0)}`}
                        tone="danger"
                    />
                    <KpiCard
                        label="Part nocturne (18h–7h)"
                        value={formatNumber(out.night_share_pct as number, 1)}
                        unit="%"
                        sublabel={`Nuit : ${formatUnit(out.night_energy_wh as number, 'Wh', 0)}`}
                        tone="info"
                        icon={Activity}
                    />
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="overflow-hidden lg:col-span-2" accentTop>
                    <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                        <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-text">
                            <Zap className="h-4 w-4 text-accent" aria-hidden="true" />
                            Inventaire des récepteurs ({appliances.length})
                        </h2>
                        <span className="font-mono text-xs text-muted">ks global : {globalSimultaneity}</span>
                    </div>
                    <div className="overflow-x-auto">
                        {appliances.length === 0 ? (
                            <div className="p-6">
                                <EmptyState
                                    icon={Zap}
                                    title="Aucun récepteur recensé"
                                    description="Ajoutez les appareils électriques du bâtiment (puissance, durée, jours/semaine, facteur de démarrage) puis exécutez le bilan."
                                    action={
                                        hasPermission(perms, 'buildings.update') && (
                                            <Button variant="primary" size="sm" onClick={openCreate}>
                                                <Plus className="h-4 w-4" />
                                                Ajouter un appareil
                                            </Button>
                                        )
                                    }
                                />
                            </div>
                        ) : (
                            <table className="min-w-full divide-y divide-border text-xs">
                                <thead className="bg-surface-raised text-left font-semibold text-muted uppercase">
                                    <tr>
                                        <th className="px-4 py-2.5">Appareil</th>
                                        <th className="px-4 py-2.5">Catégorie & Profil</th>
                                        <th className="px-4 py-2.5 text-right">P (W)</th>
                                        <th className="px-4 py-2.5 text-right">Qté</th>
                                        <th className="px-4 py-2.5 text-right" title="Heures d’utilisation par jour · jours d’utilisation par semaine">h/j · j/s</th>
                                        <th className="px-4 py-2.5 text-right">Wh/j moy.</th>
                                        <th className="px-4 py-2.5 text-right"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border bg-surface">
                                    {appliances.map((a) => {
                                        const weekFactor = (a.usage_days_per_week ?? 7) / 7;
                                        const wh = a.rated_power_w * a.quantity * a.daily_hours * a.utilization_factor * weekFactor;
                                        const hasCustomProfile = Array.isArray(a.hourly_profile_json) && a.hourly_profile_json.length === 24;
                                        const prio = PRIORITY_META[a.priority] ?? { label: a.priority, tone: 'neutral' as const };
                                        return (
                                            <tr key={a.id} className="hover:bg-surface-raised/60">
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium text-text">{a.name}</div>
                                                    <div className="font-mono text-[11px] text-muted">
                                                        {a.load_type}
                                                        {a.voltage_v ? ` ${a.voltage_v}V` : ''}
                                                        {a.nominal_current_a ? ` · ${a.nominal_current_a}A` : ''}
                                                        {' · '}cos φ {a.power_factor} · ku {a.utilization_factor} · ks {a.simultaneity_factor} · ×{a.startup_factor}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        <Badge tone="neutral">{APPLIANCE_CATEGORY_LABELS[a.category] ?? a.category}</Badge>
                                                        <Badge tone={prio.tone}>{prio.label}</Badge>
                                                        {hasCustomProfile && <Badge tone="accent">24h défini</Badge>}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(a.rated_power_w, 1)}</td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{a.quantity}</td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                                    {a.daily_hours}h · {a.usage_days_per_week ?? 7}j
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono font-semibold text-text tabular-nums">
                                                    {formatNumber(Math.round(wh), 0)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    {hasPermission(perms, 'buildings.update') && (
                                                        <div className="inline-flex items-center gap-1">
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => openEdit(a)}
                                                                aria-label={`Modifier ${a.name}`}
                                                                title="Modifier"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => setDeleting(a)}
                                                                aria-label={`Supprimer ${a.name}`}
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

                <div className="space-y-5">
                    <IssuePanel run={currentRun} />

                    {categoryBreakdown.length > 0 && (
                        <Card className="p-4">
                            <h3 className="flex items-center gap-1.5 font-heading text-xs font-semibold text-text uppercase">
                                <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                Répartition par catégorie de charge
                            </h3>
                            <div className="mt-3 space-y-2.5">
                                {categoryBreakdown.map(([cat, stats]) => (
                                    <div key={cat}>
                                        <div className="flex justify-between text-xs tabular-nums">
                                            <span className="font-medium text-text">{APPLIANCE_CATEGORY_LABELS[cat] ?? cat}</span>
                                            <span className="font-mono text-muted">
                                                {formatUnit(stats.daily_wh, 'Wh/j', 0)} ({formatNumber(stats.share_pct, 1)} %)
                                            </span>
                                        </div>
                                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                                            <div
                                                className="h-full rounded-full bg-primary"
                                                style={{ width: `${Math.min(100, stats.share_pct)}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}

                    {history.length > 0 && (
                        <Card className="p-4">
                            <h3 className="font-heading text-xs font-semibold text-text uppercase">Historique des versions</h3>
                            <div className="mt-2.5 divide-y divide-border text-xs">
                                {history.map((h) => {
                                    const st = RUN_STATUS_META[h.status] ?? { label: h.status, tone: 'neutral' as const };
                                    return (
                                        <div key={h.id} className="flex items-center justify-between py-2">
                                            <span className="font-mono font-semibold text-text">v{h.version_number}</span>
                                            <span className="font-mono text-muted tabular-nums">
                                                {formatUnit(h.summary_metrics_json?.daily_kwh as number | undefined, 'kWh/j', 2)}
                                            </span>
                                            <Badge tone={st.tone}>{st.label}</Badge>
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>
                    )}
                </div>
            </div>

            {hourlySeries.length > 0 && (
                <Card className="mt-6 p-5">
                    <h3 className="mb-4 font-heading text-sm font-semibold text-text">Courbe de charge horaire estimée (24 h)</h3>
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={hourlySeries}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--brand-border)" />
                                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} />
                                <YAxis tick={{ fontSize: 11, fill: 'var(--brand-annotation)' }} unit=" W" />
                                <Tooltip />
                                <Area
                                    type="monotone"
                                    dataKey="powerW"
                                    name="Puissance moyenne (W)"
                                    stroke="var(--brand-energy-load)"
                                    fill="var(--brand-energy-load)"
                                    fillOpacity={0.18}
                                    strokeWidth={2}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Card>
            )}

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? `Modifier « ${editing.name} »` : 'Ajouter un appareil au bilan énergétique'}
                maxWidth="max-w-3xl"
            >
                <form onSubmit={submitAppliance} className="space-y-4">
                    {!editing && (
                        <div>
                            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                                <span className="text-xs font-semibold text-text">Choisir un appareil type</span>
                                <Link href={routeUrl('appliance-library.index')} className="text-xs text-primary hover:underline">
                                    Gérer la bibliothèque
                                </Link>
                            </div>
                            <ApplianceLibraryPicker templates={applianceLibrary} onPick={pickTemplate} heightClass="max-h-48" />
                            <p className="mt-1.5 text-xs text-muted">
                                {pickedNote ?? 'Un clic remplit le formulaire ; ajustez ensuite la quantité, la puissance (plaque signalétique) et la durée.'}
                            </p>
                        </div>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <InputField
                            label="Désignation"
                            required
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            error={form.errors.name}
                            placeholder="Ex. Congélateur coffre"
                        />
                        <SelectField
                            label="Catégorie"
                            value={form.data.category}
                            onChange={(e) => form.setData('category', e.target.value)}
                        >
                            {Object.entries(APPLIANCE_CATEGORY_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </SelectField>
                        <SelectField
                            label="Type de courant"
                            hint={describeOption('load_type', form.data.load_type)}
                            value={form.data.load_type}
                            onChange={(e) => form.setData('load_type', e.target.value as 'AC' | 'DC')}
                        >
                            <option value="AC">AC (Courant alternatif)</option>
                            <option value="DC">DC (Courant continu)</option>
                        </SelectField>
                        <SelectField
                            label="Priorité"
                            hint={describeOption('priority', form.data.priority)}
                            value={form.data.priority}
                            onChange={(e) => form.setData('priority', e.target.value as Appliance['priority'])}
                        >
                            <option value="critical">Critique</option>
                            <option value="normal">Normale</option>
                            <option value="deferrable">Délestable</option>
                        </SelectField>
                        <InputField
                            label="Puissance nominale unitaire (W)"
                            type="number"
                            step="0.1"
                            required
                            value={form.data.rated_power_w}
                            onChange={(e) => form.setData('rated_power_w', e.target.value)}
                            error={form.errors.rated_power_w}
                        />
                        <InputField
                            label="Quantité"
                            type="number"
                            required
                            value={form.data.quantity}
                            onChange={(e) => form.setData('quantity', e.target.value)}
                            error={form.errors.quantity}
                        />
                        <InputField
                            label="Tension d'alimentation (V)"
                            type="number"
                            step="1"
                            value={form.data.voltage_v}
                            onChange={(e) => form.setData('voltage_v', e.target.value)}
                            error={form.errors.voltage_v}
                            hint="Optionnel — ex. 230 V AC ou 48 V DC"
                        />
                        <InputField
                            label="Courant nominal In (A)"
                            type="number"
                            step="0.01"
                            value={form.data.nominal_current_a}
                            onChange={(e) => form.setData('nominal_current_a', e.target.value)}
                            error={form.errors.nominal_current_a}
                            hint="Optionnel — issu de la plaque signalétique"
                        />
                        <InputField
                            label="Durée d'utilisation (h/j)"
                            type="number"
                            step="0.25"
                            required
                            value={form.data.daily_hours}
                            onChange={(e) => form.setData('daily_hours', e.target.value)}
                            error={form.errors.daily_hours}
                        />
                        <InputField
                            label="Jours d'utilisation / semaine (1–7)"
                            type="number"
                            min={1}
                            max={7}
                            required
                            value={form.data.usage_days_per_week}
                            onChange={(e) => form.setData('usage_days_per_week', e.target.value)}
                            error={form.errors.usage_days_per_week}
                        />
                        <InputField
                            label="Facteur de puissance cos(φ)"
                            hint={TERMS.power_factor}
                            type="number"
                            step="0.01"
                            required
                            value={form.data.power_factor}
                            onChange={(e) => form.setData('power_factor', e.target.value)}
                            error={form.errors.power_factor}
                        />
                        <InputField
                            label="Facteur de démarrage (k démarrage)"
                            hint={TERMS.startup_factor}
                            type="number"
                            step="0.1"
                            required
                            value={form.data.startup_factor}
                            onChange={(e) => form.setData('startup_factor', e.target.value)}
                            error={form.errors.startup_factor}
                        />
                        <InputField
                            label="Facteur d'utilisation (ku)"
                            hint={TERMS.utilization_factor}
                            type="number"
                            step="0.05"
                            required
                            value={form.data.utilization_factor}
                            onChange={(e) => form.setData('utilization_factor', e.target.value)}
                            error={form.errors.utilization_factor}
                        />
                        <InputField
                            label="Coefficient de simultanéité (ks)"
                            hint={TERMS.simultaneity_factor}
                            type="number"
                            step="0.05"
                            required
                            value={form.data.simultaneity_factor}
                            onChange={(e) => form.setData('simultaneity_factor', e.target.value)}
                            error={form.errors.simultaneity_factor}
                        />
                    </div>

                    {/* Visual 24-hour Schedule Picker */}
                    <div className="rounded border border-border bg-surface-raised p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-text">
                                <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                                Profil horaire 24 h (optionnel — cliquez les heures actives)
                            </span>
                            <div className="flex flex-wrap gap-1">
                                {[
                                    ['Nuit (18h–06h)', 'night'],
                                    ['Journée (07h–18h)', 'day'],
                                    ['Bureau (08h–17h)', 'office'],
                                    ['24h/24', 'always'],
                                    ['Uniforme', 'clear'],
                                ].map(([label, preset]) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => applyPreset(preset as 'night' | 'day' | 'office' | 'always' | 'clear')}
                                        className="cursor-pointer rounded border border-border-strong bg-surface px-2 py-0.5 text-[10px] font-medium text-text hover:bg-primary-soft hover:text-primary"
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="mt-3 grid grid-cols-6 gap-1 sm:grid-cols-12">
                            {activeProfile.map((val, hour) => (
                                <button
                                    key={hour}
                                    type="button"
                                    onClick={() => toggleHour(hour)}
                                    aria-pressed={val > 0}
                                    className={`cursor-pointer rounded py-1.5 font-mono text-[10px] font-semibold transition ${
                                        val > 0
                                            ? 'bg-accent text-accent-contrast'
                                            : 'border border-border bg-surface text-muted hover:bg-surface-raised'
                                    }`}
                                >
                                    {String(hour).padStart(2, '0')}h
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {editing ? 'Mettre à jour' : 'Enregistrer'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleting)}
                onClose={() => setDeleting(null)}
                onConfirm={confirmDeleteAppliance}
                title="Supprimer cet appareil ?"
                message={deleting ? `L'appareil « ${deleting.name} » sera retiré de l'inventaire énergétique. Relancez le calcul pour actualiser le bilan.` : ''}
                confirmLabel="Supprimer"
                tone="danger"
            />
        </AppLayout>
    );
}
