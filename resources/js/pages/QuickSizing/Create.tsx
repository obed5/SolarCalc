import React, { useState } from 'react';
import { Head, useForm } from '@inertiajs/react';
import axios, { AxiosError } from 'axios';
import { ArrowLeft, ArrowRight, BatteryCharging, Check, Cpu, MapPin, Minus, Plug, Plus, Sun, Trash2, Zap } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { CityField } from '@/components/ui/CityField';
import { CitySolarNote } from '@/components/domain/CitySolarNote';
import { changeCity, changeHsp } from '@/lib/citySolar';
import { TERMS, describeOption } from '@/lib/glossary';
import { ApplianceLibraryPicker } from '@/components/domain/ApplianceLibraryPicker';
import { StandardRefs } from '@/components/domain/StandardRefs';
import type { ApplianceTemplate, StandardRef } from '@/types';
import { AlertBanner, Badge, Button, Card, CheckboxField, InputField, KpiCard, SelectField } from '@/components/ui/Primitives';
import { FinancialSummary, type FinancialOutputs } from '@/components/domain/FinancialSummary';
import { formatMoney, formatNumber } from '@/lib/format';
import { routeUrl } from '@/lib/ziggy';

interface CatalogItem {
    id: number;
    manufacturer: string;
    model: string;
    unit_price_usd: number | null;
    specs_json: Record<string, number | string | null>;
}

type Period = 'day' | 'night' | 'all';

interface ApplianceRow {
    name: string;
    category: string;
    rated_power_w: string;
    quantity: string;
    daily_hours: string;
    utilization_factor: string;
    startup_factor: string;
    period: Period;
}


const CATEGORY_LABELS: Record<string, string> = {
    lighting: 'Éclairage',
    cooling: 'Froid',
    it_office: 'Bureautique / TV',
    motor: 'Moteur / pompe',
    hvac: 'Clim / ventilation',
    medical: 'Médical',
    kitchen: 'Cuisine',
    process: 'Process',
    other: 'Autre',
};

const STEPS = [
    { key: 1, label: 'Site', icon: MapPin },
    { key: 2, label: 'Consommation', icon: Plug },
    { key: 3, label: 'Système', icon: Cpu },
    { key: 4, label: 'Résultat', icon: Check },
];

const STEP_FIELDS: Record<number, string[]> = {
    1: ['city', 'country', 'usage_type', 'hsp_hours_per_day', 'solar_data_source', 'site_temp_min_c', 'site_temp_max_c'],
    2: ['consumption_mode', 'appliances', 'monthly_kwh', 'max_power_w', 'max_startup_factor', 'night_share_pct'],
    3: ['system_type', 'phase_type', 'roof_area_m2', 'panel_id', 'battery_id', 'inverter_id', 'autonomy_days', 'bus_voltage_v', 'dod_pct', 'labor_cost_usd', 'transport_cost_usd', 'margin_pct', 'tax_pct', 'grid_tariff_per_kwh', 'grid_availability_hours_per_day', 'has_generator', 'fuel_price_per_liter', 'generator_kwh_per_liter', 'price_currency'],
};

interface Preview {
    standards: Array<{ calculation: string; standards: StandardRef[] }>;
    energy: { daily_energy_kwh: number | null; demand_power_w: number | null; peak_startup_power_w: number | null; night_share_pct: number | null };
    pv: { panel: string; panel_wp: number; required_panels: number; panels: number; installed_kwp: number; required_kwp: number | null; annual_production_kwh: number | null; roof_area_m2: number | null };
    battery: { model: string; required_modules: number; modules: number; installed_kwh: number; required_kwh: number | null; bus_voltage_v: number } | null;
    inverter: {
        id: number;
        model: string;
        rated_power_w: number | null;
        surge_power_w: number | null;
        layout: { panels_per_string: number; strings_per_mppt: number; used_mppt_count: number; total_panels: number } | null;
        compatibility_status: string | null;
    } | null;
    estimate: {
        lines: Array<{ label: string; model: string; quantity: number; unit_price_usd: number; total_usd: number }>;
        equipment_usd: number;
        labor_usd: number;
        transport_usd: number;
        total_ht_usd: number;
        tax_usd: number;
        total_ttc_usd: number;
        missing_prices: string[];
    };
    financial: FinancialOutputs | null;
    notes: string[];
    issues: Array<{ severity: 'error' | 'warning'; module: string; message: string }>;
}

const fieldOf = (key: string) => key.split('.')[0];

const SOLAR_FIELDS = {
    hsp: 'hsp_hours_per_day',
    monthly: 'hsp_monthly',
    source: 'solar_data_source',
    tempMin: 'site_temp_min_c',
    tempMax: 'site_temp_max_c',
} as const;

export default function QuickSizingCreate({
    clients,
    panels,
    batteries,
    inverters,
    exchangeRate,
    applianceLibrary = [],
}: {
    clients: Array<{ id: number; name: string; city: string | null }>;
    panels: CatalogItem[];
    batteries: CatalogItem[];
    inverters: CatalogItem[];
    exchangeRate: number;
    applianceLibrary?: ApplianceTemplate[];
}) {
    const [showLibrary, setShowLibrary] = useState(true);
    const [step, setStep] = useState(1);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [loading, setLoading] = useState(false);
    const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({});
    const [newClient, setNewClient] = useState(clients.length === 0);

    // Panneau proposé par défaut : fiche complète d'abord (câblage calculable), puis le plus puissant.
    const defaultPanel = [...panels].sort((a, b) => Number(panelComplete(b)) - Number(panelComplete(a)) || Number(b.specs_json.power_wp ?? 0) - Number(a.specs_json.power_wp ?? 0))[0];

    const form = useForm({
        client_id: '' as string,
        client_name: '',
        client_phone: '',
        project_name: '',
        city: '',
        country: 'RD Congo',
        usage_type: 'residential',
        hsp_hours_per_day: '',
        hsp_monthly: '' as number[] | '',
        solar_data_source: '',
        site_temp_min_c: '',
        site_temp_max_c: '',
        consumption_mode: 'appliances' as 'appliances' | 'bill',
        appliances: [] as ApplianceRow[],
        monthly_kwh: '',
        max_power_w: '',
        max_startup_factor: '1',
        night_share_pct: '',
        system_type: 'hybrid' as 'off_grid' | 'hybrid' | 'on_grid',
        phase_type: 'single_phase' as 'single_phase' | 'three_phase',
        roof_area_m2: '',
        panel_id: defaultPanel ? String(defaultPanel.id) : '',
        battery_id: '',
        inverter_id: '',
        autonomy_days: '1',
        bus_voltage_v: '48',
        dod_pct: '',
        panel_adjust: 0,
        battery_adjust: 0,
        labor_cost_usd: '',
        transport_cost_usd: '',
        margin_pct: '0',
        tax_pct: '16',
        price_currency: 'USD',
        grid_tariff_per_kwh: '',
        grid_availability_hours_per_day: '',
        has_generator: false,
        fuel_price_per_liter: '',
        generator_kwh_per_liter: '3',
    });
    const d = form.data;
    const errors = { ...previewErrors, ...(form.errors as Record<string, string>) };
    const err = (k: string) => errors[k];

    const selectedBattery = batteries.find((b) => String(b.id) === d.battery_id);
    const dodHint = `${TERMS.dod_pct} ${selectedBattery?.specs_json.max_dod_pct ? `Fiche batterie : ${selectedBattery.specs_json.max_dod_pct} %.` : 'Laisser vide = valeur de la fiche batterie.'}`;

    const runPreview = async (overrides: Partial<typeof d> = {}) => {
        setLoading(true);
        setPreviewErrors({});
        try {
            const { data } = await axios.post<Preview>(routeUrl('quick-sizing.preview'), { ...d, ...overrides });
            setPreview(data);
            setStep(4);
        } catch (e) {
            const ax = e as AxiosError<{ errors?: Record<string, string[]>; message?: string }>;
            if (ax.response?.status === 422 && ax.response.data.errors) {
                const flat: Record<string, string> = {};
                Object.entries(ax.response.data.errors).forEach(([k, v]) => (flat[k] = v[0]));
                setPreviewErrors(flat);
                const keys = Object.keys(flat).map(fieldOf);
                const target = [1, 2, 3].find((s) => STEP_FIELDS[s].some((f) => keys.includes(f)));
                if (target) setStep(target);
            } else {
                setPreviewErrors({ general: ax.response?.data?.message ?? 'Erreur de calcul.' });
            }
        } finally {
            setLoading(false);
        }
    };

    /** Change de modèle depuis le résultat : recalcule avec le nouveau matériel (quantités remises en automatique). */
    const swap = (key: 'panel_id' | 'battery_id' | 'inverter_id', value: string) => {
        const reset = key === 'panel_id' ? { panel_adjust: 0 } : key === 'battery_id' ? { battery_adjust: 0 } : {};
        form.setData((x) => ({ ...x, [key]: value, ...reset }));
        runPreview({ [key]: value, ...reset });
    };

    const adjust = (key: 'panel_adjust' | 'battery_adjust', delta: number) => {
        const value = d[key] + delta;
        form.setData(key, value);
        runPreview({ [key]: value });
    };

    /** Ajoute une ligne, vide ou remplie depuis un appareil type de la bibliothèque (valeurs modifiables). */
    const addAppliance = (t?: ApplianceTemplate) => {
        const row: ApplianceRow = t
            ? { name: t.name, category: t.category, rated_power_w: String(t.rated_power_w), quantity: '1', daily_hours: String(t.daily_hours), utilization_factor: String(t.utilization_factor), startup_factor: String(t.startup_factor), period: t.period }
            : { name: '', category: 'other', rated_power_w: '', quantity: '1', daily_hours: '', utilization_factor: '1', startup_factor: '1', period: 'all' };
        form.setData('appliances', [...d.appliances, row]);
    };
    const setAppliance = (i: number, key: keyof ApplianceRow, value: string) =>
        form.setData('appliances', d.appliances.map((a, j) => (j === i ? { ...a, [key]: value } : a)));

    const roughDailyKwh =
        d.consumption_mode === 'bill'
            ? Number(d.monthly_kwh || 0) / 30.4375
            : d.appliances.reduce((s, a) => s + (Number(a.rated_power_w) * Number(a.quantity) * Number(a.daily_hours) * Number(a.utilization_factor)) / 1000, 0);

    const canStore = preview && preview.inverter?.layout && !preview.issues.some((i) => i.severity === 'error');

    const hasClient = Boolean(d.client_id) || d.client_name.trim() !== '';
    const clientFields = (
        <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-sm font-bold text-text">Enregistrer le devis — pour quel client ?</h2>
                {clients.length > 0 && (
                    <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setNewClient(!newClient)}>
                        {newClient ? 'Choisir un client existant' : 'Nouveau client'}
                    </button>
                )}
            </div>
            <p className="text-xs text-muted">
                Le calcul est fait sans client. Pour garder le résultat et sortir un devis, indiquez le client : il est créé automatiquement s’il est nouveau, avec le projet et le devis.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
                {newClient ? (
                    <>
                        <InputField label="Nom du client" required value={d.client_name} onChange={(e) => form.setData((x) => ({ ...x, client_name: e.target.value, client_id: '' }))} error={err('client_name')} />
                        <InputField label="Téléphone" type="tel" value={d.client_phone} onChange={(e) => form.setData('client_phone', e.target.value)} error={err('client_phone')} />
                    </>
                ) : (
                    <SelectField label="Client" required value={d.client_id} onChange={(e) => form.setData((x) => ({ ...x, client_id: e.target.value, client_name: '' }))} error={err('client_id') ?? err('client_name')} className="sm:col-span-2">
                        <option value="">— Choisir —</option>
                        {clients.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                                {c.city ? ` (${c.city})` : ''}
                            </option>
                        ))}
                    </SelectField>
                )}
                <InputField
                    label="Nom du projet"
                    value={d.project_name}
                    onChange={(e) => form.setData('project_name', e.target.value)}
                    error={err('project_name')}
                    hint={`Facultatif. Vide = « ${(newClient ? d.client_name : clients.find((c) => String(c.id) === d.client_id)?.name) || 'Client'} — ${d.city || 'Ville'} ».`}
                />
            </div>
        </Card>
    );

    return (
        <AppLayout title="Dimensionnement rapide" subtitle="4 étapes pour chiffrer un client sur le terrain. L'étude complète reste modifiable ensuite.">
            <Head title="Dimensionnement rapide" />

            <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Étapes">
                {STEPS.map((s) => {
                    const Icon = s.icon;
                    const active = s.key === step;
                    const done = s.key < step;
                    return (
                        <li key={s.key}>
                            <button
                                type="button"
                                disabled={s.key === 4 && !preview}
                                onClick={() => (s.key === 4 ? runPreview() : setStep(s.key))}
                                aria-current={active ? 'step' : undefined}
                                className={`flex w-full items-center gap-2 rounded border px-3 py-2 text-left text-xs font-semibold transition ${
                                    active ? 'border-primary bg-primary/10 text-primary' : done ? 'border-success/40 text-success' : 'border-border text-muted'
                                } disabled:opacity-50`}
                            >
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="truncate">
                                    {s.key}. {s.label}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>

            {errors.general && (
                <AlertBanner tone="danger" className="mb-4">
                    {errors.general}
                </AlertBanner>
            )}

            {/* ÉTAPE 1 */}
            {step === 1 && (
                <Card className="space-y-4 p-5">
                    <h2 className="font-heading text-sm font-bold text-text">Site</h2>
                    <p className="text-xs text-muted">
                        Le client et le projet ne sont pas nécessaires pour calculer : ils ne sont demandés qu’au moment d’enregistrer le devis.
                    </p>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <SelectField label="Usage" value={d.usage_type} onChange={(e) => form.setData('usage_type', e.target.value)}>
                            <option value="residential">Résidentiel</option>
                            <option value="commercial">Commerce / bureau</option>
                            <option value="healthcare">Santé</option>
                            <option value="agricultural">Agricole</option>
                            <option value="industrial">Industriel</option>
                            <option value="other">Autre</option>
                        </SelectField>
                        <CityField required value={d.city} onChange={(e) => { const city = e.target.value; form.setData((x) => changeCity(x, city, SOLAR_FIELDS, 'worst_month')); }} error={err('city')} />
                        <InputField label="Pays" required value={d.country} onChange={(e) => form.setData('country', e.target.value)} error={err('country')} />
                        <InputField label="Ensoleillement (HSP)" unit="h/j" type="number" step="0.01" required value={d.hsp_hours_per_day} onChange={(e) => { const hsp = e.target.value; form.setData((x) => changeHsp(x, hsp, SOLAR_FIELDS, 'worst_month')); }} error={err('hsp_hours_per_day')} hint={`${TERMS.hsp} Retenir le mois le plus défavorable (PVGIS, NASA POWER).`} />
                        <InputField label="Température minimale du site" hint={TERMS.site_temp_min} unit="°C" type="number" step="0.5" required value={d.site_temp_min_c} onChange={(e) => form.setData('site_temp_min_c', e.target.value)} error={err('site_temp_min_c')} />
                        <InputField label="Température maximale du site" hint={TERMS.site_temp_max} unit="°C" type="number" step="0.5" required value={d.site_temp_max_c} onChange={(e) => form.setData('site_temp_max_c', e.target.value)} error={err('site_temp_max_c')} />
                        <InputField label="Source des données solaires" value={d.solar_data_source} onChange={(e) => form.setData('solar_data_source', e.target.value)} hint="ex. PVGIS 5.2" />
                    </div>
                    <CitySolarNote form={d} fields={SOLAR_FIELDS} basis="worst_month" onApply={(next) => form.setData(next)} />
                </Card>
            )}

            {/* ÉTAPE 2 */}
            {step === 2 && (
                <Card className="space-y-4 p-5">
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mode de saisie">
                        {[
                            { k: 'appliances', l: 'Liste des appareils' },
                            { k: 'bill', l: 'Facture d’électricité' },
                        ].map((m) => (
                            <button
                                key={m.k}
                                type="button"
                                role="radio"
                                aria-checked={d.consumption_mode === m.k}
                                onClick={() => form.setData('consumption_mode', m.k as 'appliances' | 'bill')}
                                className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${d.consumption_mode === m.k ? 'border-primary bg-primary text-primary-contrast' : 'border-border text-muted'}`}
                            >
                                {m.l}
                            </button>
                        ))}
                    </div>

                    {d.consumption_mode === 'appliances' ? (
                        <>
                            <div className="flex flex-wrap gap-1.5">
                                <button type="button" onClick={() => setShowLibrary((v) => !v)} aria-expanded={showLibrary} className="rounded border border-border px-2.5 py-1 text-xs text-text hover:border-primary hover:text-primary">
                                    {showLibrary ? 'Masquer la bibliothèque' : 'Choisir dans la bibliothèque d’appareils'}
                                </button>
                                <button type="button" onClick={() => addAppliance()} className="rounded border border-dashed border-primary px-2.5 py-1 text-xs font-semibold text-primary">
                                    + Autre appareil
                                </button>
                            </div>
                            {showLibrary && (
                                <div>
                                    <ApplianceLibraryPicker templates={applianceLibrary} onPick={(t) => addAppliance(t)} heightClass="max-h-56" />
                                    <p className="mt-1 text-xs text-muted">Un clic ajoute l’appareil à la liste ci-dessous ; ajustez ensuite la quantité, la puissance et la durée.</p>
                                </div>
                            )}
                            {err('appliances') && <p className="text-xs text-danger">{err('appliances')}</p>}
                            {d.appliances.length > 0 && (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full text-xs">
                                        <thead className="text-left text-[10px] font-semibold text-muted uppercase">
                                            <tr>
                                                <th className="py-1 pr-2">Appareil</th>
                                                <th className="py-1 pr-2">Type</th>
                                                <th className="py-1 pr-2">W</th>
                                                <th className="py-1 pr-2">Qté</th>
                                                <th className="py-1 pr-2">h/j</th>
                                                <th className="py-1 pr-2" title="Part du temps où l'appareil tire sa puissance nominale (cycle du compresseur, thermostat…)">
                                                    Facteur d&apos;utilisation
                                                </th>
                                                <th className="py-1 pr-2" title="Pointe au démarrage / puissance nominale (moteurs, compresseurs)">
                                                    Démarrage ×
                                                </th>
                                                <th className="py-1 pr-2">Période</th>
                                                <th className="py-1 text-right">Wh/j</th>
                                                <th />
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {d.appliances.map((a, i) => {
                                                const cell = 'w-full rounded border border-border bg-surface px-1.5 py-1 text-xs';
                                                const rowErr = Object.keys(errors).find((k) => k.startsWith(`appliances.${i}.`));
                                                return (
                                                    <tr key={i} className={rowErr ? 'bg-danger/5' : ''}>
                                                        <td className="py-1 pr-2">
                                                            <input aria-label="Nom" className={cell} value={a.name} onChange={(e) => setAppliance(i, 'name', e.target.value)} />
                                                        </td>
                                                        <td className="py-1 pr-2">
                                                            <select aria-label="Type" className={cell} value={a.category} onChange={(e) => setAppliance(i, 'category', e.target.value)}>
                                                                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                                                                    <option key={k} value={k}>
                                                                        {v}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                        {(['rated_power_w', 'quantity', 'daily_hours', 'utilization_factor', 'startup_factor'] as const).map((k) => (
                                                            <td key={k} className="w-20 py-1 pr-2">
                                                                <input aria-label={k} type="number" step="any" min={0} className={cell} value={a[k]} onChange={(e) => setAppliance(i, k, e.target.value)} />
                                                            </td>
                                                        ))}
                                                        <td className="py-1 pr-2">
                                                            <select aria-label="Période" className={cell} value={a.period} onChange={(e) => setAppliance(i, 'period', e.target.value)}>
                                                                <option value="all">Jour & nuit</option>
                                                                <option value="day">Jour</option>
                                                                <option value="night">Nuit</option>
                                                            </select>
                                                        </td>
                                                        <td className="py-1 text-right font-mono tabular-nums">
                                                            {formatNumber(Number(a.rated_power_w) * Number(a.quantity) * Number(a.daily_hours) * Number(a.utilization_factor), 0)}
                                                        </td>
                                                        <td className="py-1 pl-2">
                                                            <button type="button" aria-label="Retirer" className="text-muted hover:text-danger" onClick={() => form.setData('appliances', d.appliances.filter((_, j) => j !== i))}>
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                    <p className="mt-2 text-[11px] text-muted">
                                        Valeurs indicatives, à ajuster avec le client. Un réfrigérateur de 150 W tourne environ 35 % du temps : 150 × 24 × 0,35 ≈ 1,26 kWh/j (et non 3,6 kWh/j).
                                    </p>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                            <InputField label="Consommation mensuelle (facture)" unit="kWh/mois" type="number" step="any" required value={d.monthly_kwh} onChange={(e) => form.setData('monthly_kwh', e.target.value)} error={err('monthly_kwh')} />
                            <InputField label="Puissance maximale simultanée" unit="W" type="number" step="any" required value={d.max_power_w} onChange={(e) => form.setData('max_power_w', e.target.value)} error={err('max_power_w')} hint="Somme des appareils pouvant fonctionner ensemble" />
                            <InputField label="Facteur de démarrage le plus élevé" unit="×" type="number" step="0.1" min={1} value={d.max_startup_factor} onChange={(e) => form.setData('max_startup_factor', e.target.value)} error={err('max_startup_factor')} hint="1 sans moteur ; 3 à 5 avec pompe, frigo, clim" />
                            <InputField label="Part consommée la nuit" unit="%" type="number" min={0} max={100} value={d.night_share_pct} onChange={(e) => form.setData('night_share_pct', e.target.value)} error={err('night_share_pct')} hint="Vide = consommation répartie sur 24 h" />
                        </div>
                    )}
                    <div className="rounded bg-surface-raised px-4 py-2 text-xs text-muted">
                        Estimation : <strong className="text-text">{formatNumber(roughDailyKwh, 2)} kWh/j</strong> (calcul exact à l&apos;étape 4)
                    </div>
                </Card>
            )}

            {/* ÉTAPE 3 */}
            {step === 3 && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <Card className="space-y-3 p-5">
                        <h2 className="font-heading text-sm font-bold text-text">Installation</h2>
                        <div className="grid grid-cols-2 gap-3">
                            <SelectField label="Type de système" hint={describeOption('system_type', d.system_type)} value={d.system_type} onChange={(e) => form.setData('system_type', e.target.value as typeof d.system_type)}>
                                <option value="off_grid">Autonome (sans réseau)</option>
                                <option value="hybrid">Hybride (réseau/groupe + batteries)</option>
                                <option value="on_grid">Réseau sans batterie</option>
                            </SelectField>
                            <SelectField label="Alimentation" hint={describeOption('phase_type', d.phase_type)} value={d.phase_type} onChange={(e) => form.setData('phase_type', e.target.value as typeof d.phase_type)}>
                                <option value="single_phase">Monophasé 230 V</option>
                                <option value="three_phase">Triphasé 400 V</option>
                            </SelectField>
                        </div>
                        <SelectField label="Panneau" value={d.panel_id} onChange={(e) => form.setData('panel_id', e.target.value)} error={err('panel_id')}>
                            {panels.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.manufacturer} {p.model} — {p.specs_json.power_wp} Wc{p.unit_price_usd !== null ? ` · ${formatMoney(p.unit_price_usd, 'USD')}` : ''}{panelComplete(p) ? '' : ' — fiche incomplète'}
                                </option>
                            ))}
                        </SelectField>
                        {d.system_type !== 'on_grid' && (
                            <>
                                <SelectField label="Batterie" value={d.battery_id} onChange={(e) => form.setData('battery_id', e.target.value)} error={err('battery_id')}>
                                    <option value="">Automatique (compatible avec le bus)</option>
                                    {batteries.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.manufacturer} {b.model}{batteryComplete(b) ? '' : ' — fiche incomplète'}
                                        </option>
                                    ))}
                                </SelectField>
                                <div className="grid grid-cols-3 gap-3">
                                    <InputField label="Autonomie" hint={TERMS.autonomy_days} unit="j" type="number" step="0.5" min={0.5} value={d.autonomy_days} onChange={(e) => form.setData('autonomy_days', e.target.value)} error={err('autonomy_days')} />
                                    <SelectField label="Tension batterie" hint={describeOption('bus_voltage_v', d.bus_voltage_v)} value={d.bus_voltage_v} onChange={(e) => form.setData('bus_voltage_v', e.target.value)}>
                                        {['12', '24', '48'].map((v) => (
                                            <option key={v} value={v}>
                                                {v} V
                                            </option>
                                        ))}
                                    </SelectField>
                                    <InputField label="Profondeur de décharge max. (DoD)" unit="%" type="number" value={d.dod_pct} onChange={(e) => form.setData('dod_pct', e.target.value)} error={err('dod_pct')} hint={dodHint} />
                                </div>
                            </>
                        )}
                        <SelectField label="Onduleur" value={d.inverter_id} onChange={(e) => form.setData('inverter_id', e.target.value)} error={err('inverter_id')}>
                            <option value="">Automatique (puissance, pointe, tension et chaînes vérifiées)</option>
                            {inverters.map((i) => (
                                <option key={i.id} value={i.id}>
                                    {inverterLabel(i)}
                                </option>
                            ))}
                        </SelectField>
                        <InputField label="Surface de toiture disponible" unit="m²" type="number" value={d.roof_area_m2} onChange={(e) => form.setData('roof_area_m2', e.target.value)} hint="Optionnel : vérifie que les panneaux tiennent" />
                    </Card>

                    <div className="space-y-6">
                        <Card className="space-y-3 p-5">
                            <h2 className="font-heading text-sm font-bold text-text">Chiffrage</h2>
                            <div className="grid grid-cols-2 gap-3">
                                <InputField label="Main-d'œuvre" unit="USD" type="number" value={d.labor_cost_usd} onChange={(e) => form.setData('labor_cost_usd', e.target.value)} error={err('labor_cost_usd')} />
                                <InputField label="Transport" unit="USD" type="number" value={d.transport_cost_usd} onChange={(e) => form.setData('transport_cost_usd', e.target.value)} error={err('transport_cost_usd')} />
                                <InputField label="Marge" unit="%" type="number" value={d.margin_pct} onChange={(e) => form.setData('margin_pct', e.target.value)} error={err('margin_pct')} />
                                <InputField label="TVA" unit="%" type="number" value={d.tax_pct} onChange={(e) => form.setData('tax_pct', e.target.value)} error={err('tax_pct')} />
                            </div>
                        </Card>
                        <Card className="space-y-3 p-5">
                            <h2 className="font-heading text-sm font-bold text-text">Situation actuelle du client (rentabilité, facultatif)</h2>
                            <div className="grid grid-cols-2 gap-3">
                                <SelectField label="Devise" value={d.price_currency} onChange={(e) => form.setData('price_currency', e.target.value)}>
                                    <option value="USD">USD</option>
                                    <option value="CDF">CDF (1 USD = {formatNumber(exchangeRate, 0)})</option>
                                </SelectField>
                                {d.system_type !== 'off_grid' && (
                                    <>
                                        <InputField label="Tarif réseau" unit={`${d.price_currency}/kWh`} type="number" step="any" value={d.grid_tariff_per_kwh} onChange={(e) => form.setData('grid_tariff_per_kwh', e.target.value)} error={err('grid_tariff_per_kwh')} />
                                        <InputField label="Réseau disponible" unit="h/j" type="number" min={0} max={24} value={d.grid_availability_hours_per_day} onChange={(e) => form.setData('grid_availability_hours_per_day', e.target.value)} error={err('grid_availability_hours_per_day')} />
                                    </>
                                )}
                            </div>
                            <CheckboxField label="Le client utilise un groupe électrogène" checked={d.has_generator} onChange={(e) => form.setData('has_generator', e.target.checked)} />
                            {d.has_generator && (
                                <div className="grid grid-cols-2 gap-3">
                                    <InputField label="Prix du gazole" unit={`${d.price_currency}/L`} type="number" step="any" required value={d.fuel_price_per_liter} onChange={(e) => form.setData('fuel_price_per_liter', e.target.value)} error={err('fuel_price_per_liter')} />
                                    <InputField label="Rendement du groupe" hint={TERMS.generator_kwh_per_liter} unit="kWh/L" type="number" step="0.1" value={d.generator_kwh_per_liter} onChange={(e) => form.setData('generator_kwh_per_liter', e.target.value)} />
                                </div>
                            )}
                        </Card>
                    </div>
                </div>
            )}

            {/* ÉTAPE 4 */}
            {step === 4 && preview && (
                <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <KpiCard label="Consommation" value={formatNumber(preview.energy.daily_energy_kwh ?? 0, 2)} unit="kWh/j" sublabel={`Demande ${formatNumber(preview.energy.demand_power_w ?? 0, 0)} W · pointe ${formatNumber(preview.energy.peak_startup_power_w ?? 0, 0)} W`} tone="primary" icon={Zap} />
                        <KpiCard label="Champ PV" value={formatNumber(preview.pv.installed_kwp, 2)} unit="kWc" sublabel={`${preview.pv.panels} × ${preview.pv.panel_wp} Wc`} tone="accent" icon={Sun} />
                        <KpiCard label="Stockage" value={preview.battery ? formatNumber(preview.battery.installed_kwh, 1) : '—'} unit={preview.battery ? 'kWh' : undefined} sublabel={preview.battery ? `${preview.battery.modules} batterie(s) · ${preview.battery.bus_voltage_v} V` : 'sans batterie'} tone="info" icon={BatteryCharging} />
                        <KpiCard label="Total TTC" value={formatMoney(preview.estimate.total_ttc_usd, 'USD')} sublabel={formatMoney(preview.estimate.total_ttc_usd * exchangeRate, 'CDF')} tone="success" />
                    </div>

                    {preview.issues.filter((i) => i.severity === 'error').length > 0 && (
                        <AlertBanner tone="danger" title="À corriger avant de créer le devis">
                            <ul className="list-disc pl-4">
                                {preview.issues.filter((i) => i.severity === 'error').map((i, k) => (
                                    <li key={k}>
                                        <strong>{i.module} :</strong> {i.message}
                                    </li>
                                ))}
                            </ul>
                        </AlertBanner>
                    )}
                    {preview.issues.filter((i) => i.severity === 'warning').length > 0 && (
                        <AlertBanner tone="warning" title="Points d'attention">
                            <ul className="list-disc pl-4">
                                {preview.issues.filter((i) => i.severity === 'warning').map((i, k) => (
                                    <li key={k}>
                                        <strong>{i.module} :</strong> {i.message}
                                    </li>
                                ))}
                            </ul>
                        </AlertBanner>
                    )}

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <Card className="space-y-4 p-5">
                            <h2 className="font-heading text-sm font-bold text-text">Matériel proposé</h2>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                <SelectField label="Modèle de panneau" value={d.panel_id} disabled={loading} onChange={(e) => swap('panel_id', e.target.value)}>
                                    {panels.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.manufacturer} {p.model} — {p.specs_json.power_wp} Wc{panelComplete(p) ? '' : ' — fiche incomplète'}
                                        </option>
                                    ))}
                                </SelectField>
                                {d.system_type !== 'on_grid' ? (
                                    <SelectField label="Modèle de batterie" value={d.battery_id} disabled={loading} onChange={(e) => swap('battery_id', e.target.value)}>
                                        <option value="">Automatique</option>
                                        {batteries.map((b) => (
                                            <option key={b.id} value={b.id}>
                                                {b.manufacturer} {b.model}{batteryComplete(b) ? '' : ' — fiche incomplète'}
                                            </option>
                                        ))}
                                    </SelectField>
                                ) : (
                                    <div />
                                )}
                                <SelectField label="Modèle d’onduleur" value={d.inverter_id} disabled={loading} onChange={(e) => swap('inverter_id', e.target.value)}>
                                    <option value="">Automatique (le plus adapté)</option>
                                    {inverters.map((i) => (
                                        <option key={i.id} value={i.id}>
                                            {inverterLabel(i)}
                                        </option>
                                    ))}
                                </SelectField>
                            </div>
                            <Adjuster
                                label="Panneaux"
                                detail={`${preview.pv.panel} · requis ${formatNumber(preview.pv.required_kwp ?? 0, 2)} kWc (${preview.pv.required_panels} pan.)`}
                                value={preview.pv.panels}
                                onMinus={() => adjust('panel_adjust', -1)}
                                onPlus={() => adjust('panel_adjust', 1)}
                                disabled={loading}
                            />
                            {preview.battery && (
                                <Adjuster
                                    label="Batteries"
                                    detail={`${preview.battery.model} · requis ${formatNumber(preview.battery.required_kwh ?? 0, 1)} kWh`}
                                    value={preview.battery.modules}
                                    onMinus={() => adjust('battery_adjust', -1)}
                                    onPlus={() => adjust('battery_adjust', 1)}
                                    disabled={loading}
                                />
                            )}
                            {preview.inverter ? (
                                <div className="rounded border border-border p-3 text-xs">
                                    <div className="flex items-center justify-between">
                                        <strong className="text-text">{preview.inverter.model}</strong>
                                        {preview.inverter.compatibility_status && (
                                            <Badge tone={preview.inverter.compatibility_status === 'invalid' ? 'danger' : preview.inverter.compatibility_status === 'valid' ? 'success' : 'warning'}>
                                                {preview.inverter.compatibility_status === 'valid' ? 'Compatible' : preview.inverter.compatibility_status === 'invalid' ? 'Incompatible' : 'Avec réserves'}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="mt-1 text-muted">
                                        {formatNumber(Number(preview.inverter.rated_power_w ?? 0), 0)} W nominal · {preview.inverter.surge_power_w ? `${formatNumber(Number(preview.inverter.surge_power_w), 0)} W crête` : 'crête non indiquée sur la fiche'}
                                        {preview.inverter.layout &&
                                            ` · ${preview.inverter.layout.strings_per_mppt * preview.inverter.layout.used_mppt_count} chaîne(s) de ${preview.inverter.layout.panels_per_string} panneaux sur ${preview.inverter.layout.used_mppt_count} MPPT`}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-danger">Aucun onduleur retenu.</p>
                            )}
                            {preview.notes.length > 0 && (
                                <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted">
                                    {preview.notes.map((n, k) => (
                                        <li key={k}>{n}</li>
                                    ))}
                                </ul>
                            )}
                        </Card>

                        <Card className="p-5">
                            <h2 className="mb-3 font-heading text-sm font-bold text-text">Estimation du devis</h2>
                            <table className="w-full text-xs">
                                <tbody className="divide-y divide-border">
                                    {preview.estimate.lines.map((l) => (
                                        <tr key={l.label}>
                                            <td className="py-1.5">
                                                {l.label} <span className="text-muted">× {l.quantity}</span>
                                            </td>
                                            <td className="py-1.5 text-right font-mono tabular-nums">{formatMoney(l.total_usd, 'USD')}</td>
                                        </tr>
                                    ))}
                                    <tr>
                                        <td className="py-1.5">Main-d&apos;œuvre + transport</td>
                                        <td className="py-1.5 text-right font-mono tabular-nums">{formatMoney(preview.estimate.labor_usd + preview.estimate.transport_usd, 'USD')}</td>
                                    </tr>
                                    <tr>
                                        <td className="py-1.5">Total HT (marge comprise)</td>
                                        <td className="py-1.5 text-right font-mono tabular-nums">{formatMoney(preview.estimate.total_ht_usd, 'USD')}</td>
                                    </tr>
                                    <tr>
                                        <td className="py-1.5">TVA</td>
                                        <td className="py-1.5 text-right font-mono tabular-nums">{formatMoney(preview.estimate.tax_usd, 'USD')}</td>
                                    </tr>
                                    <tr className="font-semibold text-text">
                                        <td className="py-2">Total TTC</td>
                                        <td className="py-2 text-right font-mono tabular-nums">{formatMoney(preview.estimate.total_ttc_usd, 'USD')}</td>
                                    </tr>
                                </tbody>
                            </table>
                            {preview.estimate.missing_prices.length > 0 && (
                                <p className="mt-2 text-[11px] text-warning">Prix manquant au catalogue : {preview.estimate.missing_prices.join(', ')}.</p>
                            )}
                        </Card>
                    </div>

                    <div>
                        <h2 className="mb-2 font-heading text-sm font-bold text-text">Normes de référence</h2>
                        <div className="grid gap-3 lg:grid-cols-2">
                            {preview.standards.map((g) => <StandardRefs key={g.calculation} title={g.calculation} standards={g.standards} />)}
                        </div>
                    </div>

                    {preview.financial && (
                        <div>
                            <h2 className="mb-2 font-heading text-sm font-bold text-text">Rentabilité pour le client</h2>
                            <FinancialSummary outputs={preview.financial} rateUsdCdf={exchangeRate} compact />
                        </div>
                    )}
                </div>
            )}

            {step === 4 && preview && <div className="mt-6">{clientFields}</div>}

            <div className="mt-6 flex items-center justify-between">
                <Button type="button" variant="secondary" disabled={step === 1} onClick={() => setStep(Math.max(1, step - 1))}>
                    <ArrowLeft className="h-4 w-4" /> Précédent
                </Button>
                {step < 3 && (
                    <Button type="button" onClick={() => setStep(step + 1)}>
                        Suivant <ArrowRight className="h-4 w-4" />
                    </Button>
                )}
                {step === 3 && (
                    <Button type="button" loading={loading} onClick={() => runPreview()}>
                        Calculer <ArrowRight className="h-4 w-4" />
                    </Button>
                )}
                {step === 4 && (
                    <Button type="button" variant="accent" disabled={!canStore || !hasClient || loading} loading={form.processing} title={hasClient ? undefined : 'Choisissez ou saisissez d’abord le client'} onClick={() => form.post(routeUrl('quick-sizing.store'))}>
                        <Check className="h-4 w-4" /> Créer le projet et le devis
                    </Button>
                )}
            </div>
        </AppLayout>
    );
}

/** Libellé d'onduleur avec ses données de fiche utiles au choix (puissance, phase, tension batterie). */
function inverterLabel(i: CatalogItem): string {
    const sp = i.specs_json;
    const parts = [
        sp.rated_power_w ? `${formatNumber(Number(sp.rated_power_w), 0)} W` : null,
        sp.phase_type === 'three_phase' ? 'tri' : sp.phase_type === 'single_phase' ? 'mono' : null,
        sp.battery_voltage_v ? `${sp.battery_voltage_v} V` : null,
    ].filter(Boolean);
    return `${i.manufacturer} ${i.model}${parts.length ? ` — ${parts.join(' · ')}` : ''}${inverterComplete(i) ? '' : ' — fiche incomplète'}`;
}

/** Fiche panneau utilisable pour le câblage (Voc, Vmpp, Isc, Impp connus). */
function panelComplete(p: CatalogItem): boolean {
    return ['voc_v', 'vmpp_v', 'isc_a', 'impp_a'].every((k) => p.specs_json[k] != null && p.specs_json[k] !== '');
}

/** Fiche batterie utilisable pour le stockage (tension, capacité, profondeur de décharge connues). */
function batteryComplete(b: CatalogItem): boolean {
    return ['nominal_voltage_v', 'capacity_ah', 'max_dod_pct'].every((k) => b.specs_json[k] != null && b.specs_json[k] !== '');
}

/** Fiche onduleur utilisable pour le câblage (plage MPPT, tension DC max., nombre de MPPT connus). */
function inverterComplete(i: CatalogItem): boolean {
    return ['max_dc_voltage_v', 'mppt_min_v', 'mppt_max_v', 'mppt_trackers'].every((k) => i.specs_json[k] != null && i.specs_json[k] !== '');
}

function Adjuster({ label, detail, value, onMinus, onPlus, disabled }: { label: string; detail: string; value: number; onMinus: () => void; onPlus: () => void; disabled?: boolean }) {
    return (
        <div className="flex items-center justify-between gap-3 rounded border border-border p-3">
            <div className="min-w-0 text-xs">
                <div className="font-semibold text-text">{label}</div>
                <div className="truncate text-muted">{detail}</div>
            </div>
            <div className="flex items-center gap-2">
                <button type="button" aria-label={`Retirer un(e) ${label.toLowerCase()}`} disabled={disabled || value <= 1} onClick={onMinus} className="rounded border border-border p-1.5 hover:border-primary disabled:opacity-40">
                    <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center font-mono text-sm font-bold tabular-nums">{value}</span>
                <button type="button" aria-label={`Ajouter un(e) ${label.toLowerCase()}`} disabled={disabled} onClick={onPlus} className="rounded border border-border p-1.5 hover:border-primary disabled:opacity-40">
                    <Plus className="h-3.5 w-3.5" />
                </button>
            </div>
        </div>
    );
}
