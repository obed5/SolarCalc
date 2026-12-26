import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Calculator, Camera, CheckCircle2, Plus, Trash2, Zap } from '@/components/ui/icons';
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
    Tabs,
} from '@/components/ui/Primitives';
import { EQUIPMENT_CATEGORY_LABELS, MODULE_LABELS, formatMoney, formatNumber } from '@/lib/format';
import {
    BITRATE_PRESETS,
    SECURITY_DEFAULTS,
    accessDevices,
    applySheet,
    newCamera,
    newDevice,
    toFields,
    type CameraRow,
    type CatalogRow,
    type DeviceRow,
    type LowVoltageModule,
    type SecurityModule,
} from '@/lib/lowVoltage';
import type { Building, CalculationRun, EquipmentItem, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

const MODULES: LowVoltageModule[] = ['video_surveillance', 'access_control', 'intrusion_alarm', 'intercom', 'fire_detection'];

interface PageProps {
    project: Project;
    building: Building;
    /** Tableau vide quand aucune étude n'existe (sérialisation PHP). */
    runs: Partial<Record<LowVoltageModule, CalculationRun>> | [];
    syncedModules: string[];
    catalog: CatalogRow[];
    equipmentCategories: Record<LowVoltageModule, Array<EquipmentItem['category']>>;
}

interface PanelProps {
    project: Project;
    building: Building;
    run: CalculationRun | null;
    synced: boolean;
    catalog: CatalogRow[];
}

export default function LowVoltageShow({ project, building, runs, syncedModules, catalog, equipmentCategories }: PageProps) {
    const { url } = usePage();
    const requested = new URLSearchParams(url.split('?')[1] ?? '').get('tab') as LowVoltageModule | null;
    const [tab, setTab] = useState<LowVoltageModule>(requested && MODULES.includes(requested) ? requested : 'video_surveillance');
    const byModule = runs as Partial<Record<LowVoltageModule, CalculationRun>>;

    return (
        <AppLayout
            title="Courants faibles"
            subtitle={`${project.reference} — ${project.name} · ${building.code}`}
            actions={
                <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Bâtiment
                    </Button>
                </Link>
            }
        >
            <Head title={`Courants faibles — ${building.code}`} />
            <ProjectContextBar project={project} building={building} activeStep="low_voltage" />

            <Tabs
                className="mt-5"
                activeKey={tab}
                onChange={(key) => setTab(key as LowVoltageModule)}
                tabs={MODULES.map((m) => ({
                    key: m,
                    label: MODULE_LABELS[m],
                    badge: byModule[m] ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="étude calculée" />
                    ) : undefined,
                }))}
            />

            {/* Les cinq formulaires restent montés : changer d'onglet ne perd pas la saisie. */}
            {MODULES.map((m) => {
                const run = byModule[m] ?? null;
                const props: PanelProps = {
                    project,
                    building,
                    run,
                    synced: syncedModules.includes(m),
                    catalog: catalog.filter((c) => equipmentCategories[m].includes(c.category)),
                };
                return (
                    <div key={m} hidden={tab !== m} className="mt-5">
                        {m === 'video_surveillance' ? (
                            <VideoPanel key={run?.id ?? 'new'} {...props} />
                        ) : (
                            <SecurityPanel key={run?.id ?? 'new'} system={m} {...props} />
                        )}
                    </div>
                );
            })}
        </AppLayout>
    );
}

// ---------------------------------------------------------------------------------------------
// Éléments communs
// ---------------------------------------------------------------------------------------------

function EquipmentSelect({
    label,
    items,
    value,
    onPick,
    error,
}: {
    label: string;
    items: CatalogRow[];
    value: string;
    onPick: (id: string, item: CatalogRow | undefined) => void;
    error?: string;
}) {
    return (
        <SelectField
            label={label}
            value={value}
            onChange={(e) => onPick(e.target.value, items.find((i) => String(i.id) === e.target.value))}
            error={error}
        >
            <option value="">{items.length ? 'À choisir plus tard' : 'Aucun article au catalogue'}</option>
            {items.map((i) => (
                <option key={i.id} value={i.id}>
                    {i.manufacturer} {i.model}
                    {i.unit_price_usd !== null ? ` — ${formatMoney(i.unit_price_usd, 'USD')}` : ''}
                </option>
            ))}
        </SelectField>
    );
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2 className="font-heading text-base font-bold text-text">{title}</h2>
                    {hint && <p className="mt-0.5 max-w-2xl text-xs text-muted">{hint}</p>}
                </div>
                {action}
            </div>
            {children}
        </Card>
    );
}

function RowFrame({ index, label, onRemove, children }: { index: number; label: string; onRemove?: () => void; children: React.ReactNode }) {
    return (
        <fieldset className="rounded border border-border bg-bg p-4">
            <legend className="sr-only">
                {label} {index + 1}
            </legend>
            <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-muted">
                    {label} {index + 1}
                </span>
                {onRemove && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onRemove}
                        aria-label={`Retirer ${label.toLowerCase()} ${index + 1}`}
                        className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
        </fieldset>
    );
}

function RunBar({ processing, dirty, hasRun }: { processing: boolean; dirty: boolean; hasRun: boolean }) {
    const { auth } = usePage<SharedPageProps>().props;
    if (!hasPermission(auth.user?.permissions, 'studies.run')) return null;
    return (
        <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={processing}>
                <Calculator className="h-4 w-4" aria-hidden="true" /> Calculer
            </Button>
            {hasRun && dirty && <span className="text-xs text-muted">Modifications non calculées : les résultats ci-dessous sont ceux du dernier calcul.</span>}
        </div>
    );
}

interface BomRow {
    key: string;
    label: string;
    quantity: number;
    unit: string;
    equipment_item_id: number | null;
}

function Results({
    project,
    building,
    run,
    synced,
    catalog,
    system,
    children,
}: PanelProps & { system: LowVoltageModule; children: React.ReactNode }) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const [syncing, setSyncing] = useState(false);

    if (!run) {
        return <EmptyState icon={Camera} title="Pas encore de résultat" description="Remplissez le formulaire puis cliquez sur « Calculer »." />;
    }
    const bom = (run.outputs_json.bom as BomRow[] | undefined) ?? [];
    const loads = (run.outputs_json.loads as unknown[] | undefined) ?? [];

    const sync = () =>
        router.post(
            routeUrl('projects.buildings.low-voltage.energy', { project: project.id, building: building.id, system }),
            {},
            { preserveScroll: true, onStart: () => setSyncing(true), onFinish: () => setSyncing(false) },
        );

    return (
        <div className="space-y-5">
            {bom.length > 0 && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>}

            {bom.length > 0 && (
                <Card className="overflow-hidden">
                    <div className="border-b border-border px-5 py-3.5">
                        <h2 className="font-heading text-sm font-bold text-text">Matériel à prévoir</h2>
                        <p className="text-xs text-muted">
                            Repris dans un nouveau devis du projet. Les lignes sans article du catalogue arrivent à 0 USD, à chiffrer.
                        </p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-border text-sm">
                            <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                                <tr>
                                    <th className="px-5 py-2.5">Matériel</th>
                                    <th className="px-5 py-2.5">Article du catalogue</th>
                                    <th className="px-5 py-2.5 text-right">Quantité</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {bom.map((row) => {
                                    const item = catalog.find((c) => c.id === row.equipment_item_id);
                                    return (
                                        <tr key={row.key}>
                                            <td className="px-5 py-2.5 font-medium text-text">{row.label}</td>
                                            <td className="px-5 py-2.5 text-xs text-muted">{item ? `${item.manufacturer} ${item.model}` : 'À choisir'}</td>
                                            <td className="px-5 py-2.5 text-right font-mono whitespace-nowrap text-text tabular-nums">
                                                {formatNumber(row.quantity, 0)} {row.quantity > 1 ? `${row.unit}s` : row.unit}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {loads.length > 0 && hasPermission(perms, 'buildings.update') && (
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="max-w-xl text-xs text-muted">
                        <p className="text-sm font-semibold text-text">Alimenter ce matériel par le solaire</p>
                        <p>
                            {synced
                                ? 'Déjà présent dans le bilan énergétique. Mettez-le à jour après chaque nouveau calcul.'
                                : 'Ajoute sa consommation (24 h sur 24, priorité critique) au bilan énergétique du bâtiment.'}
                        </p>
                    </div>
                    <Button type="button" variant="secondary" size="sm" loading={syncing} onClick={sync}>
                        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        {synced ? 'Mettre à jour le bilan énergétique' : 'Ajouter au bilan énergétique'}
                    </Button>
                </Card>
            )}

            <IssuePanel run={run} />
        </div>
    );
}

const kpi = (value: unknown, decimals = 0) => (typeof value === 'number' ? formatNumber(value, decimals) : '—');

/** Retire « equipment_ids » du tableau vide envoyé par PHP. */
const savedIds = (run: CalculationRun | null) => toFields<Record<string, string>>({ ...((run?.inputs_json.equipment_ids as object) ?? {}) });

// ---------------------------------------------------------------------------------------------
// Vidéosurveillance
// ---------------------------------------------------------------------------------------------

type VideoForm = {
    technology: string;
    cameras: CameraRow[];
    retention_days: string;
    storage_margin_pct: string;
    mirrored: boolean;
    disk_size_tb: string;
    recorder_channels: string;
    recorder_max_bandwidth_mbps: string;
    recorder_disk_bays: string;
    recorder_max_disk_tb: string;
    recorder_power_w: string;
    switch_poe_ports: string;
    switch_poe_budget_w: string;
    switch_power_w: string;
    power_reserve_pct: string;
    power_supply_current_a: string;
    cable_slack_pct: string;
    equipment_ids: Record<string, string>;
};

const VIDEO_DEFAULTS: VideoForm = {
    technology: 'ip',
    cameras: [newCamera('Extérieur')],
    retention_days: '30',
    storage_margin_pct: '10',
    mirrored: false,
    disk_size_tb: '4',
    recorder_channels: '',
    recorder_max_bandwidth_mbps: '',
    recorder_disk_bays: '',
    recorder_max_disk_tb: '',
    recorder_power_w: '',
    switch_poe_ports: '8',
    switch_poe_budget_w: '',
    switch_power_w: '',
    power_reserve_pct: '20',
    power_supply_current_a: '5',
    cable_slack_pct: '10',
    equipment_ids: {},
};

function VideoPanel(props: PanelProps) {
    const { project, building, run, catalog } = props;
    const form = useForm<VideoForm>(
        run ? { ...VIDEO_DEFAULTS, ...toFields<Partial<VideoForm>>(run.inputs_json), equipment_ids: savedIds(run) } : VIDEO_DEFAULTS,
    );
    const { data } = form;
    const errors = form.errors as Record<string, string>;
    const isIp = data.technology === 'ip';
    const of = (category: EquipmentItem['category']) => catalog.filter((c) => c.category === category);
    const set = (patch: Partial<VideoForm>) => form.setData({ ...data, ...patch });
    const setCamera = (i: number, patch: Partial<CameraRow>) => set({ cameras: data.cameras.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
    const pick = (key: string, id: string, patch: Partial<VideoForm> = {}) => set({ ...patch, equipment_ids: { ...data.equipment_ids, [key]: id } });
    const field = (key: keyof VideoForm) => ({
        value: data[key] as string,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value } as Partial<VideoForm>),
        error: errors[key],
        type: 'number',
        min: 0,
        step: 'any',
    });
    const o = run?.outputs_json ?? {};

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('projects.buildings.low-voltage.run', { project: project.id, building: building.id, system: 'video_surveillance' }), {
            preserveScroll: true,
        });
    };

    return (
        <div className="space-y-5">
            <form onSubmit={submit} className="space-y-5" noValidate>
                <Section
                    title="Caméras"
                    hint="Une ligne par zone ou par modèle. Les débits proposés sont des ordres de grandeur : utilisez celui réglé dans la caméra."
                    action={
                        <Button type="button" variant="secondary" size="sm" onClick={() => set({ cameras: [...data.cameras, newCamera()] })}>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter une zone
                        </Button>
                    }
                >
                    <div className="mb-4 max-w-sm">
                        <SelectField label="Technologie" value={data.technology} onChange={(e) => set({ technology: e.target.value })} error={errors.technology}>
                            <option value="ip">IP (câble réseau, alimentation PoE)</option>
                            <option value="analog">Analogique HD (coaxial, alimentation 12 V)</option>
                        </SelectField>
                    </div>
                    {errors.cameras && <p className="mb-3 text-xs text-danger">{errors.cameras}</p>}
                    <div className="space-y-3">
                        {data.cameras.map((c, i) => {
                            const input = (key: keyof CameraRow) => ({
                                value: c[key],
                                onChange: (e: React.ChangeEvent<HTMLInputElement>) => setCamera(i, { [key]: e.target.value }),
                                error: errors[`cameras.${i}.${key}`],
                            });
                            const number = { type: 'number', min: 0, step: 'any' };
                            return (
                                <RowFrame
                                    key={i}
                                    index={i}
                                    label="Zone"
                                    onRemove={data.cameras.length > 1 ? () => set({ cameras: data.cameras.filter((_, k) => k !== i) }) : undefined}
                                >
                                    <InputField label="Emplacement" required placeholder="Ex. Parking" {...input('name')} />
                                    <InputField label="Nombre de caméras" required {...number} step="1" {...input('quantity')} />
                                    <EquipmentSelect
                                        label="Modèle du catalogue"
                                        items={of('camera')}
                                        value={c.equipment_item_id}
                                        error={errors[`cameras.${i}.equipment_item_id`]}
                                        onPick={(id, item) =>
                                            setCamera(i, {
                                                ...applySheet(c, item, { power_w: 'consumption_w', bitrate_mbps: 'video_bitrate_mbps' }, ['bitrate_mbps']),
                                                equipment_item_id: id,
                                            })
                                        }
                                    />
                                    <InputField label="Puissance max par caméra" unit="W" hint="Infrarouge allumé, sur la fiche" {...number} {...input('power_w')} />
                                    <SelectField
                                        label="Débit usuel"
                                        value=""
                                        onChange={(e) => e.target.value && setCamera(i, { bitrate_mbps: e.target.value.split('|')[1] })}
                                    >
                                        <option value="">Choisir une aide…</option>
                                        {BITRATE_PRESETS.map((p) => (
                                            <option key={p.label} value={`${p.label}|${p.mbps}`}>
                                                {p.label} : {p.mbps} Mbit/s
                                            </option>
                                        ))}
                                    </SelectField>
                                    <InputField label="Débit par caméra" required unit="Mbit/s" {...number} {...input('bitrate_mbps')} />
                                    <InputField label="Heures enregistrées par jour" required unit="h" {...number} max={24} {...input('hours_per_day')} />
                                    <div className="grid grid-cols-2 gap-2">
                                        <InputField label="Câble moyen" required unit="m" {...number} {...input('avg_cable_m')} />
                                        <InputField label="Le plus long" unit="m" {...number} {...input('max_cable_m')} />
                                    </div>
                                </RowFrame>
                            );
                        })}
                    </div>
                </Section>

                <Section title="Enregistrement" hint="Laissez vide ce qui n'est pas connu : l'étude signale ce qui reste à vérifier.">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <InputField label="Durée de conservation" required unit="jours" {...field('retention_days')} step="1" />
                        <EquipmentSelect
                            label="Disque dur"
                            items={of('storage_disk')}
                            value={data.equipment_ids.disk ?? ''}
                            error={errors['equipment_ids.disk']}
                            onPick={(id, item) => pick('disk', id, applySheet({ disk_size_tb: data.disk_size_tb }, item, { disk_size_tb: 'disk_capacity_tb' }, ['disk_size_tb']))}
                        />
                        <InputField label="Capacité d'un disque" required unit="To" {...field('disk_size_tb')} />
                        <InputField label="Marge de stockage" required unit="%" {...field('storage_margin_pct')} />
                        <EquipmentSelect
                            label="Enregistreur"
                            items={of('video_recorder')}
                            value={data.equipment_ids.recorder ?? ''}
                            error={errors['equipment_ids.recorder']}
                            onPick={(id, item) =>
                                pick(
                                    'recorder',
                                    id,
                                    applySheet<Partial<VideoForm>>({}, item, {
                                        recorder_channels: 'video_channels',
                                        recorder_max_bandwidth_mbps: 'max_bandwidth_mbps',
                                        recorder_disk_bays: 'disk_bays',
                                        recorder_max_disk_tb: 'max_disk_tb',
                                        recorder_power_w: 'consumption_w',
                                    }),
                                )
                            }
                        />
                        <InputField label="Voies" hint="Vide : taille choisie automatiquement" {...field('recorder_channels')} step="1" />
                        <InputField label="Débit entrant max" unit="Mbit/s" {...field('recorder_max_bandwidth_mbps')} />
                        <InputField label="Emplacements de disque" {...field('recorder_disk_bays')} step="1" />
                        <InputField label="Taille max par disque" unit="To" {...field('recorder_max_disk_tb')} />
                        <InputField label="Puissance de l'enregistreur" unit="W" hint="Disques compris" {...field('recorder_power_w')} />
                        <CheckboxField
                            label="Copie sur deux disques"
                            hint="Double le nombre de disques"
                            checked={data.mirrored}
                            onChange={(e) => set({ mirrored: e.target.checked })}
                        />
                    </div>
                </Section>

                <Section title={isIp ? 'Switch PoE et câblage' : 'Alimentation et câblage'}>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {isIp ? (
                            <>
                                <EquipmentSelect
                                    label="Switch PoE"
                                    items={of('network')}
                                    value={data.equipment_ids.switch ?? ''}
                                    error={errors['equipment_ids.switch']}
                                    onPick={(id, item) =>
                                        pick(
                                            'switch',
                                            id,
                                            applySheet(
                                                {
                                                    switch_poe_ports: data.switch_poe_ports,
                                                    switch_poe_budget_w: data.switch_poe_budget_w,
                                                    switch_power_w: data.switch_power_w,
                                                },
                                                item,
                                                { switch_poe_ports: 'poe_ports', switch_poe_budget_w: 'poe_budget_w', switch_power_w: 'consumption_w' },
                                                ['switch_poe_ports'],
                                            ),
                                        )
                                    }
                                />
                                <InputField label="Ports PoE par switch" required {...field('switch_poe_ports')} step="1" />
                                <InputField label="Puissance PoE totale" unit="W" {...field('switch_poe_budget_w')} />
                                <InputField label="Consommation propre du switch" unit="W" hint="Sans les caméras" {...field('switch_power_w')} />
                            </>
                        ) : (
                            <InputField label="Courant d'une alimentation 12 V" required unit="A" {...field('power_supply_current_a')} />
                        )}
                        <InputField label="Réserve de puissance" required unit="%" {...field('power_reserve_pct')} />
                        <EquipmentSelect
                            label="Câble"
                            items={of('cable')}
                            value={data.equipment_ids.cable ?? ''}
                            error={errors['equipment_ids.cable']}
                            onPick={(id) => pick('cable', id)}
                        />
                        <InputField label="Marge de câble" required unit="%" {...field('cable_slack_pct')} />
                    </div>
                </Section>
                <RunBar processing={form.processing} dirty={form.isDirty} hasRun={run !== null} />
            </form>

            <Results {...props} system="video_surveillance">
                <KpiCard
                    label="Stockage nécessaire"
                    value={kpi(o.required_storage_tb, 2)}
                    unit="To"
                    sublabel={`${kpi(o.disk_count)} disque(s), environ ${kpi(o.actual_retention_days)} jours`}
                />
                <KpiCard label="Débit total" value={kpi(o.total_bitrate_mbps, 1)} unit="Mbit/s" sublabel={`${kpi(o.camera_count)} caméra(s)`} />
                <KpiCard
                    label="Enregistreur"
                    value={kpi(o.recorder_count)}
                    sublabel={`${kpi(o.recorder_channels)} voies${typeof o.poe_class === 'string' ? ` · ${o.poe_class}` : ''}`}
                />
                <KpiCard label="Consommation" value={kpi(o.total_power_w || null)} unit="W" sublabel={`${kpi(o.daily_energy_kwh || null, 2)} kWh par jour`} />
            </Results>
        </div>
    );
}

// ---------------------------------------------------------------------------------------------
// Contrôle d'accès, alarme, interphone, détection incendie
// ---------------------------------------------------------------------------------------------

const SECURITY_TEXT: Record<SecurityModule, { hint: string; points: string; panel: string; category: EquipmentItem['category'] }> = {
    access_control: {
        hint: 'Une ventouse consomme en permanence : son courant se met au repos. Une gâche à émission ne consomme qu’à l’ouverture.',
        points: 'Portes occupées par unité',
        panel: 'Contrôleur',
        category: 'access_control',
    },
    intrusion_alarm: {
        hint: 'Mettez 0 aux appareils non utilisés. Un contact d’ouverture ne consomme rien.',
        points: 'Zones occupées par unité',
        panel: 'Centrale d’alarme',
        category: 'intrusion_alarm',
    },
    intercom: {
        hint: 'Mettez 0 aux appareils non utilisés. Un secours de 0 h veut dire sans batterie.',
        points: 'Postes occupés par unité',
        panel: 'Centrale ou alimentation',
        category: 'intercom',
    },
    fire_detection: {
        hint: 'Quantités à fixer avec le professionnel qualifié qui valide l’implantation : l’application ne la calcule pas.',
        points: 'Adresses occupées par unité',
        panel: 'Centrale incendie',
        category: 'fire_detection',
    },
};

type SecurityForm = {
    devices: DeviceRow[];
    panel_capacity: string;
    panel_standby_ma: string;
    panel_alarm_ma: string;
    supply_voltage_v: string;
    standby_hours: string;
    alarm_minutes: string;
    battery_unit_ah: string;
    cable_slack_pct: string;
    equipment_ids: Record<string, string>;
};

function SecurityPanel({ system, ...props }: PanelProps & { system: SecurityModule }) {
    const { project, building, run, catalog } = props;
    const text = SECURITY_TEXT[system];
    const defaults: SecurityForm = {
        panel_capacity: '',
        panel_standby_ma: '',
        panel_alarm_ma: '',
        battery_unit_ah: '7',
        cable_slack_pct: '10',
        equipment_ids: {},
        ...SECURITY_DEFAULTS[system],
    };
    const form = useForm<SecurityForm>(
        run ? { ...defaults, ...toFields<Partial<SecurityForm>>(run.inputs_json), equipment_ids: savedIds(run) } : defaults,
    );
    const [doors, setDoors] = useState('1');
    const [exitReader, setExitReader] = useState(false);
    const { data } = form;
    const errors = form.errors as Record<string, string>;
    const set = (patch: Partial<SecurityForm>) => form.setData({ ...data, ...patch });
    const setDevice = (i: number, patch: Partial<DeviceRow>) => set({ devices: data.devices.map((d, k) => (k === i ? { ...d, ...patch } : d)) });
    const pick = (key: string, id: string, patch: Partial<SecurityForm> = {}) => set({ ...patch, equipment_ids: { ...data.equipment_ids, [key]: id } });
    const field = (key: keyof SecurityForm) => ({
        value: data[key] as string,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value } as Partial<SecurityForm>),
        error: errors[key],
        type: 'number',
        min: 0,
        step: 'any',
    });
    const deviceItems = catalog.filter((c) => c.category !== 'battery' && c.category !== 'cable');
    const o = run?.outputs_json ?? {};

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('projects.buildings.low-voltage.run', { project: project.id, building: building.id, system }), { preserveScroll: true });
    };

    return (
        <div className="space-y-5">
            {system === 'fire_detection' && (
                <AlertBanner tone="warning" title="Sécurité des personnes">
                    Cette étude chiffre le matériel, la batterie et le câble. Elle ne remplace pas l’étude d’implantation ni sa validation par un
                    professionnel qualifié.
                </AlertBanner>
            )}
            <form onSubmit={submit} className="space-y-5" noValidate>
                {system === 'access_control' && (
                    <Section title="Remplir à partir du nombre de portes" hint="Remplace la liste des appareils ci-dessous.">
                        <div className="flex flex-wrap items-end gap-4">
                            <InputField label="Nombre de portes" type="number" min={1} step="1" value={doors} onChange={(e) => setDoors(e.target.value)} />
                            <CheckboxField
                                label="Badge aussi pour sortir"
                                hint="Sinon, un bouton de sortie"
                                checked={exitReader}
                                onChange={(e) => setExitReader(e.target.checked)}
                            />
                            <Button type="button" variant="secondary" onClick={() => set({ devices: accessDevices(Number(doors), exitReader) })}>
                                Remplir la liste
                            </Button>
                        </div>
                    </Section>
                )}

                <Section
                    title="Appareils"
                    hint={text.hint}
                    action={
                        <Button type="button" variant="secondary" size="sm" onClick={() => set({ devices: [...data.devices, newDevice()] })}>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter un appareil
                        </Button>
                    }
                >
                    {errors.devices && <p className="mb-3 text-xs text-danger">{errors.devices}</p>}
                    <div className="space-y-3">
                        {data.devices.map((d, i) => {
                            const input = (key: keyof DeviceRow) => ({
                                value: d[key],
                                onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDevice(i, { [key]: e.target.value }),
                                error: errors[`devices.${i}.${key}`],
                            });
                            const number = { type: 'number', min: 0, step: 'any' };
                            return (
                                <RowFrame
                                    key={i}
                                    index={i}
                                    label="Appareil"
                                    onRemove={data.devices.length > 1 ? () => set({ devices: data.devices.filter((_, k) => k !== i) }) : undefined}
                                >
                                    <InputField label="Désignation" required {...input('name')} />
                                    <InputField label="Quantité" required {...number} step="1" {...input('quantity')} />
                                    <EquipmentSelect
                                        label="Modèle du catalogue"
                                        items={deviceItems}
                                        value={d.equipment_item_id}
                                        error={errors[`devices.${i}.equipment_item_id`]}
                                        onPick={(id, item) =>
                                            setDevice(i, {
                                                ...applySheet(d, item, { standby_ma: 'standby_current_ma', alarm_ma: 'alarm_current_ma' }),
                                                equipment_item_id: id,
                                            })
                                        }
                                    />
                                    <InputField label={text.points} required {...number} step="1" {...input('points')} />
                                    <InputField label="Courant au repos" unit="mA" {...number} {...input('standby_ma')} />
                                    <InputField label="Courant en action" unit="mA" {...number} {...input('alarm_ma')} />
                                    <InputField label="Câble moyen" required unit="m" {...number} {...input('avg_cable_m')} />
                                </RowFrame>
                            );
                        })}
                    </div>
                </Section>

                <Section title={`${text.panel}, secours et câblage`}>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <EquipmentSelect
                            label={text.panel}
                            items={catalog.filter((c) => c.category === text.category)}
                            value={data.equipment_ids.panel ?? ''}
                            error={errors['equipment_ids.panel']}
                            onPick={(id, item) =>
                                pick(
                                    'panel',
                                    id,
                                    applySheet<Partial<SecurityForm>>({}, item, {
                                        panel_capacity: 'panel_capacity',
                                        panel_standby_ma: 'standby_current_ma',
                                        panel_alarm_ma: 'alarm_current_ma',
                                    }),
                                )
                            }
                        />
                        <InputField label="Capacité" hint="Sur la fiche" {...field('panel_capacity')} step="1" />
                        <InputField label="Courant au repos" unit="mA" {...field('panel_standby_ma')} />
                        <InputField label="Courant en action" unit="mA" {...field('panel_alarm_ma')} />
                        <SelectField
                            label="Tension d'alimentation"
                            value={data.supply_voltage_v}
                            onChange={(e) => set({ supply_voltage_v: e.target.value })}
                            error={errors.supply_voltage_v}
                        >
                            <option value="12">12 V</option>
                            <option value="24">24 V</option>
                            <option value="48">48 V</option>
                        </SelectField>
                        <InputField label="Secours au repos" required unit="h" hint="0 : sans batterie" {...field('standby_hours')} />
                        <InputField label="Puis en action" required unit="min" {...field('alarm_minutes')} />
                        <InputField label="Capacité d'une batterie 12 V" required unit="Ah" {...field('battery_unit_ah')} />
                        <EquipmentSelect
                            label="Batterie"
                            items={catalog.filter((c) => c.category === 'battery' && Number(c.specs_json?.nominal_voltage_v) === 12)}
                            value={data.equipment_ids.battery ?? ''}
                            error={errors['equipment_ids.battery']}
                            onPick={(id, item) =>
                                pick('battery', id, applySheet({ battery_unit_ah: data.battery_unit_ah }, item, { battery_unit_ah: 'capacity_ah' }, ['battery_unit_ah']))
                            }
                        />
                        <EquipmentSelect
                            label="Câble"
                            items={catalog.filter((c) => c.category === 'cable')}
                            value={data.equipment_ids.cable ?? ''}
                            error={errors['equipment_ids.cable']}
                            onPick={(id) => pick('cable', id)}
                        />
                        <InputField label="Marge de câble" required unit="%" {...field('cable_slack_pct')} />
                    </div>
                    {deviceItems.length === 0 && (
                        <p className="mt-4 text-xs text-muted">
                            Aucun article « {EQUIPMENT_CATEGORY_LABELS[text.category]} » au catalogue : les quantités sont calculées, les prix seront à saisir dans
                            le devis.
                        </p>
                    )}
                </Section>
                <RunBar processing={form.processing} dirty={form.isDirty} hasRun={run !== null} />
            </form>

            <Results {...props} system={system}>
                <KpiCard label={text.panel} value={kpi(o.panel_count)} sublabel={`${kpi(o.device_count)} appareil(s)`} />
                <KpiCard
                    label="Batterie par centrale"
                    value={o.battery_ah_per_panel === 0 ? 'Sans' : kpi(o.battery_ah_per_panel, 1)}
                    unit={o.battery_ah_per_panel === 0 ? undefined : 'Ah'}
                    sublabel={`${kpi(o.battery_count)} batterie(s) 12 V`}
                />
                <KpiCard label="Alimentation" value={kpi(o.supply_current_a, 1)} unit="A" sublabel={`sous ${String(run?.inputs_json.supply_voltage_v ?? '—')} V, par centrale`} />
                <KpiCard label="Consommation" value={kpi(o.total_power_w, 1)} unit="W" sublabel={`${kpi(o.daily_energy_kwh, 2)} kWh par jour`} />
            </Results>
        </div>
    );
}
