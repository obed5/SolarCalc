import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Download, ExternalLink, FileText, Package, Pencil, Plus, Search, Trash2, Upload } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { PdfActions } from '@/components/ui/PdfActions';
import { TERMS } from '@/lib/glossary';
import {
    AlertBanner,
    Badge,
    Button,
    Card,
    ConfirmDialog,
    DemoBadge,
    EmptyState,
    InputField,
    Modal,
    Pagination,
    SelectField,
} from '@/components/ui/Primitives';
import type { EquipmentItem, Paginated, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { EQUIPMENT_CATEGORY_GROUPS, EQUIPMENT_CATEGORY_LABELS, EQUIPMENT_SPEC_LABELS, formatMoney, formatNumber, type SemanticTone } from '@/lib/format';

/** Caractéristiques indispensables aux calculs (mêmes listes que EquipmentRequest). */
const REQUIRED_SPECS: Partial<Record<EquipmentItem['category'], string[]>> = {
    pv_panel: ['power_wp', 'voc_v', 'vmpp_v', 'isc_a', 'impp_a'],
    battery: ['chemistry', 'nominal_voltage_v', 'capacity_ah', 'energy_kwh', 'max_dod_pct', 'efficiency_pct'],
    inverter: [
        'rated_power_w',
        'surge_power_w',
        'phase_type',
        'inverter_type',
        'max_pv_power_w',
        'max_dc_voltage_v',
        'mppt_min_v',
        'mppt_max_v',
        'mppt_max_current_a',
        'mppt_max_isc_a',
        'mppt_trackers',
    ],
    mppt_controller: ['max_dc_voltage_v', 'max_charge_current_a'],
};

interface CatalogProps {
    items: Paginated<EquipmentItem>;
    filters: { category: string; search: string; sheet: string };
    sheets: Record<SheetFilter, number>;
    canExport: boolean;
}

type SheetFilter = NonNullable<EquipmentItem['readiness']>['status'] | 'no_price';

/** État d'une fiche au regard des calculs de dimensionnement. */
const SHEET_META: Record<SheetFilter, { label: string; help: string; tone: SemanticTone }> = {
    blocked: { label: 'À compléter', help: 'Calcul impossible : une donnée indispensable manque.', tone: 'danger' },
    partial: { label: 'À préciser', help: 'Calcul possible, mais certains contrôles sont ignorés ou supposés.', tone: 'warning' },
    ready: { label: 'Complète', help: 'Toutes les données utiles au calcul sont renseignées.', tone: 'success' },
    no_pv_input: {
        label: 'Sans entrée solaire',
        help: 'Convertisseur sans MPPT déclaré : à associer à un régulateur, hors dimensionnement rapide.',
        tone: 'neutral',
    },
    no_price: { label: 'Sans prix', help: 'Compté à 0 USD dans les devis.', tone: 'warning' },
};

/** Pour une batterie, « efficiency_pct » est le rendement aller-retour. */
const specLabel = (key: string, category: EquipmentItem['category']) =>
    EQUIPMENT_SPEC_LABELS[category === 'battery' && key === 'efficiency_pct' ? 'round_trip_efficiency_pct' : key] ?? key;
const specNames = (keys: string[], category: EquipmentItem['category']) => keys.map((k) => specLabel(k, category)).join(', ');

const categoryLabels = EQUIPMENT_CATEGORY_LABELS;

/** Champs des courants faibles, proposés vides : à relever sur la fiche du fabricant. */
const SECURITY_SPECS = ['supply_voltage_v', 'standby_current_ma', 'alarm_current_ma', 'panel_capacity'];
const LOW_VOLTAGE_SPECS: Partial<Record<EquipmentItem['category'], string[]>> = {
    camera: ['resolution_mp', 'consumption_w', 'video_bitrate_mbps', 'lens_mm', 'ir_range_m'],
    video_recorder: ['video_channels', 'max_bandwidth_mbps', 'disk_bays', 'max_disk_tb', 'consumption_w'],
    storage_disk: ['disk_capacity_tb'],
    network: ['ports', 'poe_ports', 'poe_budget_w', 'consumption_w'],
    access_control: SECURITY_SPECS,
    intrusion_alarm: SECURITY_SPECS,
    intercom: SECURITY_SPECS,
    fire_detection: SECURITY_SPECS,
    telephony: ['extensions', 'phone_lines', 'consumption_w'],
    tv_distribution: ['tv_outputs', 'gain_db', 'loss_db', 'consumption_w'],
};

function CategoryOptions() {
    return EQUIPMENT_CATEGORY_GROUPS.map((g) => (
        <optgroup key={g.label} label={g.label}>
            {g.categories.map((c) => (
                <option key={c} value={c}>
                    {categoryLabels[c]}
                </option>
            ))}
        </optgroup>
    ));
}

export default function CatalogIndex({ items, filters, sheets, canExport }: CatalogProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [search, setSearch] = useState(filters.search);
    const [category, setCategory] = useState(filters.category);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<EquipmentItem | null>(null);
    const [confirmTarget, setConfirmTarget] = useState<EquipmentItem | null>(null);

    const form = useForm<{
        category: EquipmentItem['category'];
        manufacturer: string;
        model: string;
        sku: string;
        datasheet_reference: string;
        datasheet_url: string;
        datasheet_file: File | null;
        source_name: string;
        unit_price_usd: string;
        unit_label: string;
        specs_json: Record<string, string | number>;
    }>({
        category: 'pv_panel',
        manufacturer: '',
        model: '',
        sku: '',
        datasheet_reference: '',
        datasheet_url: '',
        datasheet_file: null,
        source_name: '',
        unit_price_usd: '',
        unit_label: 'pièce',
        specs_json: {
            power_wp: 550,
            voc_v: 49.8,
            vmpp_v: 41.9,
            isc_a: 13.9,
            impp_a: 13.1,
            temp_coeff_voc_pct: -0.28,
            temp_coeff_vmpp_pct: -0.34,
            noct_c: 45,
            area_m2: 2.58,
            weight_kg: 28,
            max_series_fuse_a: 25,
        },
    });

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (item: EquipmentItem) => {
        setEditing(item);
        // Les caractéristiques exigées par les moteurs mais absentes de la fiche apparaissent vides, à compléter.
        const flatSpecs: Record<string, string | number> = Object.fromEntries(
            [
                ...(REQUIRED_SPECS[item.category] ?? []),
                ...(LOW_VOLTAGE_SPECS[item.category] ?? []),
                ...(item.readiness?.missing_required ?? []),
                ...(item.readiness?.missing_advised ?? []),
            ].map((k) => [k, '']),
        );
        for (const [k, v] of Object.entries(item.specs_json ?? {})) {
            flatSpecs[k] = typeof v === 'number' || typeof v === 'string' ? v : String(v ?? '');
        }
        form.setData({
            category: item.category,
            manufacturer: item.manufacturer,
            model: item.model,
            sku: item.sku ?? '',
            datasheet_reference: item.datasheet_reference,
            datasheet_url: item.datasheet_url ?? '',
            datasheet_file: null,
            source_name: item.source_name,
            unit_price_usd: item.unit_price_usd !== null ? String(item.unit_price_usd) : '',
            unit_label: item.unit_label,
            specs_json: flatSpecs,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const switchCategory = (cat: EquipmentItem['category']) => {
        const defaults: Partial<Record<EquipmentItem['category'], Record<string, string | number>>> = {
            pv_panel: { power_wp: 550, voc_v: 49.8, vmpp_v: 41.9, isc_a: 13.9, impp_a: 13.1, temp_coeff_voc_pct: -0.28, temp_coeff_vmpp_pct: -0.34, noct_c: 45, area_m2: 2.58, weight_kg: 28 },
            battery: { chemistry: 'LFP', nominal_voltage_v: 48, capacity_ah: 100, energy_kwh: 5.12, max_dod_pct: 85, efficiency_pct: 95, max_charge_current_a: 50, max_discharge_current_a: 80 },
            inverter: { rated_power_w: 10000, surge_power_w: 20000, phase_type: 'three_phase', inverter_type: 'hybrid', max_pv_power_w: 13000, max_dc_voltage_v: 800, mppt_min_v: 200, mppt_max_v: 650, mppt_max_current_a: 26, mppt_max_isc_a: 34, mppt_trackers: 2, battery_voltage_v: 48, max_charge_current_a: 200, max_discharge_current_a: 200, efficiency_pct: 97 },
            mppt_controller: { controller_type: 'MPPT', max_dc_voltage_v: 250, max_charge_current_a: 100, max_pv_power_w: 5800, battery_voltage_v: 48, efficiency_pct: 98 },
            cable: { section_mm2: 6, material: 'Cu', insulation: 'XLPE', voltage_rating_v: 1500 },
            protection: { voltage_v: 1000, rating_a: 20, curve: 'C' },
            accessory: { material: 'Aluminium', notes: '' },
        };
        form.setData({ ...form.data, category: cat, specs_json: defaults[cat] ?? Object.fromEntries((LOW_VOLTAGE_SPECS[cat] ?? []).map((k) => [k, ''])) });
    };

    const updateSpec = (key: string, val: string) => {
        const numeric = Number(val);
        form.setData('specs_json', {
            ...form.data.specs_json,
            [key]: val === '' ? '' : Number.isNaN(numeric) ? val : numeric,
        });
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.transform((data) => ({ ...data, _method: 'PUT' }));
            form.post(routeUrl('catalog.update', editing.id), {
                forceFormData: true,
                onSuccess: () => {
                    setModalOpen(false);
                    setEditing(null);
                    form.transform((d) => d);
                },
            });
        } else {
            form.transform((d) => d);
            form.post(routeUrl('catalog.store'), {
                forceFormData: true,
                onSuccess: () => {
                    setModalOpen(false);
                    form.reset();
                },
            });
        }
    };

    const applyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(routeUrl('catalog.index'), { search, category, sheet: filters.sheet }, { preserveState: true });
    };

    const filterSheet = (sheet: SheetFilter) => {
        router.get(
            routeUrl('catalog.index'),
            { search, category, sheet: filters.sheet === sheet ? '' : sheet },
            { preserveState: true, preserveScroll: true }
        );
    };

    const resetFilters = () => {
        setSearch('');
        setCategory('');
        router.get(routeUrl('catalog.index'));
    };

    const confirmArchive = () => {
        if (!confirmTarget) return;
        router.delete(routeUrl('catalog.destroy', confirmTarget.id), {
            onFinish: () => setConfirmTarget(null),
        });
    };

    const summarizeSpecs = (item: EquipmentItem): string => {
        const s = item.specs_json;
        if (item.category === 'pv_panel') {
            return `${formatNumber(s.power_wp as number, 0)} Wc · Voc ${formatNumber(s.voc_v as number, 1)} V · Vmpp ${formatNumber(s.vmpp_v as number, 1)} V · Isc ${formatNumber(s.isc_a as number, 1)} A`;
        }
        if (item.category === 'battery') {
            return `${String(s.chemistry ?? '')} · ${formatNumber(s.nominal_voltage_v as number, 1)} V · ${formatNumber(s.capacity_ah as number, 0)} Ah · DoD ${formatNumber(s.max_dod_pct as number, 0)} %`;
        }
        if (item.category === 'inverter') {
            return `${formatNumber(s.rated_power_w as number, 0)} W (${s.phase_type === 'three_phase' ? '3~' : '1~'}) · MPPT ${formatNumber(s.mppt_min_v as number, 0)}–${formatNumber(s.mppt_max_v as number, 0)} V · Vdc max ${formatNumber(s.max_dc_voltage_v as number, 0)} V`;
        }
        if (item.category === 'mppt_controller') {
            return `${String(s.controller_type ?? 'MPPT')} · ${formatNumber(s.max_dc_voltage_v as number, 0)} Vdc · ${formatNumber(s.max_charge_current_a as number, 0)} A · Bus ${formatNumber(s.battery_voltage_v as number, 0)} V`;
        }
        return Object.entries(s)
            .filter(([, v]) => v !== null && v !== '')
            .slice(0, 4)
            .map(([k, v]) => `${EQUIPMENT_SPEC_LABELS[k] ?? k}: ${String(v)}`)
            .join(' · ');
    };

    return (
        <AppLayout
            title="Catalogue équipements"
            subtitle="Matériel solaire, électrique et courants faibles, avec la source de chaque fiche"
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    {canExport && (
                        <a
                            href={`${routeUrl('catalog.export')}?${new URLSearchParams(filters).toString()}`}
                            title={
                                filters.category || filters.search || filters.sheet
                                    ? 'Exporte seulement les articles filtrés'
                                    : 'Exporte tout le catalogue'
                            }
                        >
                            <Button variant="secondary" size="sm" tabIndex={-1}>
                                <Download className="h-4 w-4" aria-hidden="true" />
                                Exporter Excel ({items.total})
                            </Button>
                        </a>
                    )}
                    {hasPermission(perms, 'catalog.manage') && (
                        <>
                            <Link href={routeUrl('catalog.import')}>
                                <Button variant="secondary" size="sm" tabIndex={-1}>
                                    <Upload className="h-4 w-4" aria-hidden="true" />
                                    Importer Excel
                                </Button>
                            </Link>
                            <Button variant="primary" size="sm" onClick={openCreate}>
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                Ajouter un équipement
                            </Button>
                        </>
                    )}
                </div>
            }
        >
            <Head title="Catalogue matériel" />

            <Card className="p-4">
                <form onSubmit={applyFilters} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="relative flex-1">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                            aria-hidden="true"
                        />
                        <input
                            type="text"
                            aria-label="Rechercher un équipement"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par fabricant, modèle, SKU ou référence fiche technique…"
                            className="min-h-[38px] w-full rounded border border-border-strong bg-surface py-2 pr-3 pl-9 text-sm text-text placeholder:text-muted/70 focus:border-primary"
                        />
                    </div>
                    <select
                        aria-label="Filtrer par catégorie"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="min-h-[38px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-text focus:border-primary"
                    >
                        <option value="">Toutes catégories</option>
                        <CategoryOptions />
                    </select>
                    <div className="flex gap-2">
                        <Button type="submit" variant="secondary">
                            Filtrer
                        </Button>
                        {(filters.search || filters.category || filters.sheet) && (
                            <Button type="button" variant="ghost" onClick={resetFilters}>
                                Réinitialiser
                            </Button>
                        )}
                    </div>
                </form>

                <div className="mt-4 border-t border-border pt-4">
                    <h2 className="text-xs font-semibold text-text">État des fiches pour le dimensionnement</h2>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {(Object.keys(SHEET_META) as SheetFilter[])
                            .filter((key) => sheets[key] > 0 || filters.sheet === key)
                            .map((key) => (
                                <button
                                    key={key}
                                    type="button"
                                    aria-pressed={filters.sheet === key}
                                    title={SHEET_META[key].help}
                                    onClick={() => filterSheet(key)}
                                    className={`flex min-h-[38px] items-center gap-2 rounded border px-3 py-1.5 text-xs transition hover:bg-bg ${
                                        filters.sheet === key ? 'border-primary bg-primary-soft' : 'border-border'
                                    }`}
                                >
                                    <span className="font-heading text-base font-extrabold text-text tabular-nums">{sheets[key]}</span>
                                    <Badge tone={SHEET_META[key].tone}>{SHEET_META[key].label}</Badge>
                                </button>
                            ))}
                    </div>
                    {filters.sheet && (
                        <p className="mt-2 text-xs text-muted">{SHEET_META[filters.sheet as SheetFilter].help}</p>
                    )}
                </div>
            </Card>

            <Card className="mt-5 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border text-sm">
                        <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                            <tr>
                                <th className="px-5 py-3">Catégorie</th>
                                <th className="px-5 py-3">Fabricant &amp; Modèle</th>
                                <th className="px-5 py-3">Spécifications clés</th>
                                <th className="px-5 py-3">Fiche &amp; Source</th>
                                <th className="px-5 py-3 text-right">Prix réf. (USD)</th>
                                <th className="px-5 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-surface">
                            {items.data.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-6">
                                        <EmptyState
                                            icon={Package}
                                            title="Aucun équipement trouvé"
                                            description="Ajoutez une référence sourcée ou modifiez les filtres."
                                            action={
                                                hasPermission(perms, 'catalog.manage') && (
                                                    <Button size="sm" onClick={openCreate}>
                                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                                        Ajouter un équipement
                                                    </Button>
                                                )
                                            }
                                        />
                                    </td>
                                </tr>
                            ) : (
                                items.data.map((item) => (
                                    <tr key={item.id} className="hover:bg-bg/60">
                                        <td className="px-5 py-3.5">
                                            <Badge tone="info">{categoryLabels[item.category]}</Badge>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <div className="flex flex-wrap items-center gap-2 font-medium text-text">
                                                <span>
                                                    {item.manufacturer} — {item.model}
                                                </span>
                                                {item.is_demo && <DemoBadge />}
                                            </div>
                                            {item.sku && <div className="font-mono text-xs text-muted">{item.sku}</div>}
                                        </td>
                                        <td className="px-5 py-3.5 font-mono text-xs text-text tabular-nums">
                                            {summarizeSpecs(item)}
                                            {item.readiness && item.readiness.status !== 'ready' && (
                                                <div className="mt-1.5 max-w-md font-body whitespace-normal text-muted">
                                                    <Badge tone={SHEET_META[item.readiness.status].tone}>
                                                        {SHEET_META[item.readiness.status].label}
                                                    </Badge>
                                                    <span className="mt-1 block">
                                                        {item.readiness.status === 'no_pv_input'
                                                            ? 'À associer à un régulateur solaire.'
                                                            : `Manque : ${specNames(
                                                                  item.readiness.status === 'blocked'
                                                                      ? item.readiness.missing_required
                                                                      : item.readiness.missing_advised,
                                                                  item.category
                                                              )}`}
                                                    </span>
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-muted">
                                            <div className="font-mono font-medium text-text">{item.datasheet_reference}</div>
                                            <div className="max-w-xs truncate text-xs text-muted">{item.source_name}</div>
                                            <div className="mt-0.5 flex flex-wrap gap-2">
                                                {item.datasheet_url && (
                                                    <a
                                                        href={item.datasheet_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                                                    >
                                                        Lien fiche <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                                    </a>
                                                )}
                                                {item.datasheet_file_path && (
                                                    <div className="mt-1">
                                                        <PdfActions url={routeUrl('catalog.datasheet', item.id)} label="PDF joint" />
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono font-semibold text-text tabular-nums">
                                            {item.unit_price_usd !== null ? formatMoney(item.unit_price_usd, 'USD') : '—'}
                                            <div className="text-xs font-normal text-muted">/{item.unit_label}</div>
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            {item.can_manage && (
                                                <div className="inline-flex items-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openEdit(item)}
                                                        aria-label={`Modifier ${item.manufacturer} ${item.model}`}
                                                        title="Modifier"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setConfirmTarget(item)}
                                                        aria-label={`Archiver ${item.manufacturer} ${item.model}`}
                                                        title="Archiver"
                                                        className="text-danger hover:bg-danger-soft hover:text-danger"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </Button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="px-5 pb-4">
                    <Pagination paginated={items} />
                </div>
            </Card>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={
                    editing
                        ? `Modifier ${editing.manufacturer} ${editing.model}`
                        : 'Ajouter un équipement sourcé au catalogue'
                }
                subtitle="Règle d'ingénierie : renseignez toujours la référence de fiche technique et la source réelle."
                maxWidth="max-w-3xl"
            >
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField
                            label="Catégorie"
                            required
                            value={form.data.category}
                            onChange={(e) => switchCategory(e.target.value as EquipmentItem['category'])}
                        >
                            <CategoryOptions />
                        </SelectField>
                        <InputField
                            label="Fabricant"
                            required
                            value={form.data.manufacturer}
                            onChange={(e) => form.setData('manufacturer', e.target.value)}
                            error={form.errors.manufacturer}
                        />
                        <InputField
                            label="Modèle exact"
                            required
                            value={form.data.model}
                            onChange={(e) => form.setData('model', e.target.value)}
                            error={form.errors.model}
                        />
                        <InputField
                            label="SKU / Code interne"
                            value={form.data.sku}
                            onChange={(e) => form.setData('sku', e.target.value)}
                        />
                        <InputField
                            label="Référence fiche technique"
                            required
                            value={form.data.datasheet_reference}
                            onChange={(e) => form.setData('datasheet_reference', e.target.value)}
                            error={form.errors.datasheet_reference}
                            placeholder="Ex. DS-JKM550M-72HL4-V-2025"
                        />
                        <InputField
                            label="Source de la donnée"
                            required
                            value={form.data.source_name}
                            onChange={(e) => form.setData('source_name', e.target.value)}
                            error={form.errors.source_name}
                            placeholder="Ex. Fiche constructeur officielle / Distributeur agréé"
                        />
                        <InputField
                            label="URL fiche technique PDF (http/https)"
                            type="url"
                            value={form.data.datasheet_url}
                            onChange={(e) => form.setData('datasheet_url', e.target.value)}
                            error={form.errors.datasheet_url}
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <InputField
                                label="Prix unitaire"
                                unit="USD"
                                type="number"
                                step="0.01"
                                value={form.data.unit_price_usd}
                                onChange={(e) => form.setData('unit_price_usd', e.target.value)}
                            />
                            <InputField
                                label="Unité"
                                required
                                value={form.data.unit_label}
                                onChange={(e) => form.setData('unit_label', e.target.value)}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <InputField
                                label="Joindre la fiche technique PDF (max 10 Mo, stockage privé)"
                                type="file"
                                accept="application/pdf,.pdf"
                                onChange={(e) => form.setData('datasheet_file', e.target.files?.[0] ?? null)}
                                error={form.errors.datasheet_file}
                            />
                        </div>
                    </div>

                    <div className="rounded border border-border bg-bg p-4">
                        <div className="mb-3 font-mono text-xs font-semibold text-text uppercase">
                            Caractéristiques techniques ({categoryLabels[form.data.category]})
                        </div>
                        {editing?.readiness && editing.readiness.status !== 'ready' && editing.category === form.data.category && (
                            <AlertBanner
                                tone={editing.readiness.status === 'blocked' ? 'warning' : 'info'}
                                title="Valeurs à relever sur la fiche du fabricant ou l’étiquette"
                                className="mb-4"
                            >
                                {editing.readiness.missing_required.length > 0 && (
                                    <p>
                                        {editing.readiness.status === 'no_pv_input'
                                            ? 'Seulement si l’appareil a une entrée solaire : '
                                            : 'Indispensable au calcul : '}
                                        {specNames(editing.readiness.missing_required, editing.category)}.
                                    </p>
                                )}
                                {editing.readiness.missing_advised.length > 0 && (
                                    <p>Utile pour des contrôles complets : {specNames(editing.readiness.missing_advised, editing.category)}.</p>
                                )}
                                <p>Laissez vide ce que vous ne connaissez pas.</p>
                            </AlertBanner>
                        )}
                        <div className="grid gap-3 sm:grid-cols-3">
                            {Object.entries(form.data.specs_json).map(([key, val]) => (
                                <InputField
                                    key={key}
                                    label={specLabel(key, form.data.category)}
                                    hint={TERMS[key]}
                                    value={String(val ?? '')}
                                    onChange={(e) => updateSpec(key, e.target.value)}
                                    error={(form.errors as Record<string, string>)[`specs_json.${key}`]}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Enregistrer dans le catalogue
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={confirmTarget !== null}
                onClose={() => setConfirmTarget(null)}
                onConfirm={confirmArchive}
                title="Archiver l'équipement"
                message={
                    confirmTarget
                        ? `Confirmez-vous l'archivage de « ${confirmTarget.manufacturer} ${confirmTarget.model} » ?`
                        : ''
                }
                confirmLabel="Archiver"
            />
        </AppLayout>
    );
}
