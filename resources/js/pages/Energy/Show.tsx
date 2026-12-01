import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Calculator,
    Clock,
    Pencil,
    Plus,
    Trash2,
    Zap,
} from 'lucide-react';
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
import IssuePanel from '@/components/domain/IssuePanel';
import { Badge, Button, Card, InputField, Modal, SelectField } from '@/components/ui/Primitives';
import type { Appliance, Building, CalculationRun, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface EnergyShowProps {
    project: Project;
    building: Building;
    appliances: Appliance[];
    currentRun: CalculationRun | null;
    history: Array<Pick<CalculationRun, 'id' | 'version_number' | 'status' | 'engine_version' | 'summary_metrics_json' | 'created_at'>>;
}

const empty24h = (): number[] => Array.from({ length: 24 }, () => 0);

export default function EnergyShow({ project, building, appliances, currentRun, history }: EnergyShowProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Appliance | null>(null);
    const [running, setRunning] = useState(false);

    const form = useForm<{
        name: string;
        category: string;
        load_type: 'AC' | 'DC';
        rated_power_w: string;
        power_factor: string;
        startup_factor: string;
        quantity: string;
        daily_hours: string;
        utilization_factor: string;
        simultaneity_factor: string;
        priority: Appliance['priority'];
        hourly_profile_json: number[] | null;
    }>({
        name: '',
        category: 'lighting',
        load_type: 'AC',
        rated_power_w: '100',
        power_factor: '0.90',
        startup_factor: '1.0',
        quantity: '1',
        daily_hours: '6',
        utilization_factor: '1.0',
        simultaneity_factor: '1.0',
        priority: 'normal',
        hourly_profile_json: null,
    });

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (a: Appliance) => {
        setEditing(a);
        form.setData({
            name: a.name,
            category: a.category,
            load_type: a.load_type,
            rated_power_w: String(a.rated_power_w),
            power_factor: String(a.power_factor),
            startup_factor: String(a.startup_factor),
            quantity: String(a.quantity),
            daily_hours: String(a.daily_hours),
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
        router.post(
            routeUrl('projects.buildings.energy.run', [project.id, building.id]),
            { global_simultaneity_factor: 1.0 },
            { onFinish: () => setRunning(false) }
        );
    };

    const removeAppliance = (id: number) => {
        router.delete(routeUrl('projects.buildings.energy.appliances.destroy', [project.id, building.id, id]));
    };

    const out = (currentRun?.outputs_json ?? {}) as Record<string, unknown>;
    const hourlySeries = Array.isArray(out.hourly_profile_w)
        ? (out.hourly_profile_w as number[]).map((w, h) => ({
              hour: `${String(h).padStart(2, '0')}h`,
              powerW: w,
          }))
        : [];

    const activeProfile = form.data.hourly_profile_json ?? empty24h();

    return (
        <AppLayout
            title={`Bilan énergétique — ${building.code}`}
            subtitle={`${building.name} · Projet ${project.reference}`}
            actions={
                <div className="flex items-center gap-2">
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
                        <Button variant="accent" size="sm" disabled={running} onClick={runCalculation}>
                            <Calculator className="h-4 w-4" />
                            {running ? 'Calcul...' : 'Exécuter le bilan'}
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={`Bilan énergétique — ${building.code}`} />

            {currentRun && Object.keys(out).length > 0 && (
                <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    <Card className="p-4">
                        <div className="text-xs text-slate-500">Conso. quotidienne</div>
                        <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                            {String(out.daily_energy_kwh ?? 0)} kWh/j
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                            {String(out.daily_energy_wh ?? 0)} Wh/j
                        </div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-slate-500">Conso. mensuelle / annuelle</div>
                        <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                            {String(out.monthly_energy_kwh ?? 0)} kWh/m
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                            {String(out.annual_energy_kwh ?? 0)} kWh/an
                        </div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-slate-500">Puissance appelée</div>
                        <div className="mt-1 text-xl font-bold text-amber-700 tabular-nums">
                            {String(out.active_demand_power_w ?? 0)} W
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                            {String(out.apparent_demand_power_va ?? 0)} VA (cos φ {String(out.weighted_power_factor ?? 1)})
                        </div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-slate-500">Pointe démarrage</div>
                        <div className="mt-1 text-xl font-bold text-rose-700 tabular-nums">
                            {String(out.peak_startup_power_w ?? 0)} W
                        </div>
                        <div className="text-[11px] text-slate-400">Installée : {String(out.installed_power_w ?? 0)} W</div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-slate-500">Part nocturne (18h–7h)</div>
                        <div className="mt-1 text-xl font-bold text-sky-700 tabular-nums">
                            {String(out.night_share_pct ?? 0)} %
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                            Nuit : {String(out.night_energy_wh ?? 0)} Wh
                        </div>
                    </Card>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="overflow-hidden lg:col-span-2">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <Zap className="h-4 w-4 text-amber-500" />
                            Inventaire des récepteurs ({appliances.length})
                        </h2>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-xs">
                            <thead className="bg-slate-50 text-left font-semibold text-slate-600 uppercase">
                                <tr>
                                    <th className="px-4 py-2.5">Appareil</th>
                                    <th className="px-4 py-2.5">Profil</th>
                                    <th className="px-4 py-2.5 text-right">P (W)</th>
                                    <th className="px-4 py-2.5 text-right">Qté</th>
                                    <th className="px-4 py-2.5 text-right">h/j</th>
                                    <th className="px-4 py-2.5 text-right">Wh/j</th>
                                    <th className="px-4 py-2.5 text-right"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                                {appliances.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                                            Aucun appareil saisi. Ajoutez vos récepteurs puis lancez le calcul.
                                        </td>
                                    </tr>
                                ) : (
                                    appliances.map((a) => {
                                        const wh = a.rated_power_w * a.quantity * a.daily_hours * a.utilization_factor;
                                        const hasCustomProfile = Array.isArray(a.hourly_profile_json) && a.hourly_profile_json.length === 24;
                                        return (
                                            <tr key={a.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium text-slate-900">{a.name}</div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {a.load_type} · cos φ {a.power_factor} · ku {a.utilization_factor} · k_start ×{a.startup_factor}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        <Badge tone={a.priority === 'critical' ? 'rose' : 'slate'}>{a.priority}</Badge>
                                                        {hasCustomProfile && <Badge tone="amber">24h défini</Badge>}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{a.rated_power_w}</td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{a.quantity}</td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{a.daily_hours}</td>
                                                <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                                    {Math.round(wh)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    {hasPermission(perms, 'buildings.update') && (
                                                        <div className="inline-flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => openEdit(a)}
                                                                title="Modifier"
                                                                className="text-slate-500 hover:text-amber-700"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => removeAppliance(a.id)}
                                                                title="Supprimer"
                                                                className="text-rose-500 hover:text-rose-700"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>

                <div className="space-y-5">
                    <IssuePanel run={currentRun} />

                    {history.length > 0 && (
                        <Card className="p-4">
                            <h3 className="text-xs font-semibold text-slate-700 uppercase">Historique des versions</h3>
                            <div className="mt-2.5 divide-y divide-slate-100 text-xs">
                                {history.map((h) => (
                                    <div key={h.id} className="flex items-center justify-between py-2">
                                        <span className="font-mono font-semibold text-slate-800">v{h.version_number}</span>
                                        <span className="tabular-nums text-slate-600">
                                            {String(h.summary_metrics_json?.daily_kwh ?? '—')} kWh/j
                                        </span>
                                        <Badge tone={h.status === 'valid' ? 'emerald' : 'amber'}>{h.status}</Badge>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>
            </div>

            {hourlySeries.length > 0 && (
                <Card className="mt-6 p-5">
                    <h3 className="mb-4 text-sm font-semibold text-slate-900">Courbe de charge horaire estimée (24 h)</h3>
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={hourlySeries}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} unit=" W" />
                                <Tooltip />
                                <Area
                                    type="monotone"
                                    dataKey="powerW"
                                    name="Puissance moyenne (W)"
                                    stroke="#d97706"
                                    fill="#fde68a"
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
                            <option value="lighting">Éclairage</option>
                            <option value="cooling">Froid / Réfrigération</option>
                            <option value="it_office">Informatique / Bureautique</option>
                            <option value="motor">Moteur / Pompage</option>
                            <option value="hvac">Climatisation / HVAC</option>
                            <option value="medical">Médical</option>
                            <option value="kitchen">Cuisine</option>
                            <option value="process">Process industriel</option>
                            <option value="other">Autre</option>
                        </SelectField>
                        <SelectField
                            label="Type de courant"
                            value={form.data.load_type}
                            onChange={(e) => form.setData('load_type', e.target.value as 'AC' | 'DC')}
                        >
                            <option value="AC">AC</option>
                            <option value="DC">DC</option>
                        </SelectField>
                        <SelectField
                            label="Priorité"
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
                            label="Durée d'utilisation (h/j)"
                            type="number"
                            step="0.25"
                            required
                            value={form.data.daily_hours}
                            onChange={(e) => form.setData('daily_hours', e.target.value)}
                            error={form.errors.daily_hours}
                        />
                        <InputField
                            label="Facteur de puissance cos(φ)"
                            type="number"
                            step="0.01"
                            required
                            value={form.data.power_factor}
                            onChange={(e) => form.setData('power_factor', e.target.value)}
                        />
                        <InputField
                            label="Facteur démarrage (k_start)"
                            type="number"
                            step="0.1"
                            required
                            value={form.data.startup_factor}
                            onChange={(e) => form.setData('startup_factor', e.target.value)}
                        />
                        <InputField
                            label="Facteur d'utilisation (ku)"
                            type="number"
                            step="0.05"
                            required
                            value={form.data.utilization_factor}
                            onChange={(e) => form.setData('utilization_factor', e.target.value)}
                        />
                    </div>

                    {/* Visual 24-hour Schedule Picker */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                <Clock className="h-3.5 w-3.5 text-amber-600" />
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
                                        className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-amber-50"
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="mt-3 grid grid-cols-12 gap-1">
                            {activeProfile.map((val, hour) => (
                                <button
                                    key={hour}
                                    type="button"
                                    onClick={() => toggleHour(hour)}
                                    className={`rounded py-1.5 font-mono text-[10px] font-semibold transition ${
                                        val > 0
                                            ? 'bg-amber-500 text-slate-950 shadow-2xs'
                                            : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                                    }`}
                                >
                                    {String(hour).padStart(2, '0')}h
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {editing ? 'Mettre à jour' : 'Enregistrer'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
