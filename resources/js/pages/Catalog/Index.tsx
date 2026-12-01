import React, { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { ExternalLink, FileText, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import {
    Badge,
    Button,
    Card,
    DemoBadge,
    InputField,
    Modal,
    SelectField,
} from '@/components/ui/Primitives';
import type { EquipmentItem, Paginated, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface CatalogProps {
    items: Paginated<EquipmentItem>;
    filters: { category: string; search: string };
}

const categoryLabels: Record<EquipmentItem['category'], string> = {
    pv_panel: 'Panneau PV',
    battery: 'Batterie',
    inverter: 'Onduleur',
    mppt_controller: 'Régulateur MPPT',
    cable: 'Câble',
    protection: 'Protection',
    accessory: 'Accessoire',
};

export default function CatalogIndex({ items, filters }: CatalogProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;

    const [search, setSearch] = useState(filters.search);
    const [category, setCategory] = useState(filters.category);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<EquipmentItem | null>(null);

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
        const flatSpecs: Record<string, string | number> = {};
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
        const defaults: Record<EquipmentItem['category'], Record<string, string | number>> = {
            pv_panel: { power_wp: 550, voc_v: 49.8, vmpp_v: 41.9, isc_a: 13.9, impp_a: 13.1, temp_coeff_voc_pct: -0.28, temp_coeff_vmpp_pct: -0.34, noct_c: 45, area_m2: 2.58, weight_kg: 28 },
            battery: { chemistry: 'LFP', nominal_voltage_v: 48, capacity_ah: 100, energy_kwh: 5.12, max_dod_pct: 85, efficiency_pct: 95, max_charge_current_a: 50, max_discharge_current_a: 80 },
            inverter: { rated_power_w: 10000, surge_power_w: 20000, phase_type: 'three_phase', inverter_type: 'hybrid', max_pv_power_w: 13000, max_dc_voltage_v: 800, mppt_min_v: 200, mppt_max_v: 650, mppt_max_current_a: 26, mppt_max_isc_a: 34, mppt_trackers: 2, battery_voltage_v: 48, max_charge_current_a: 200, max_discharge_current_a: 200, efficiency_pct: 97 },
            mppt_controller: { max_dc_voltage_v: 250, max_charge_current_a: 100, battery_voltage_v: 48 },
            cable: { section_mm2: 6, material: 'Cu', insulation: 'XLPE', voltage_rating_v: 1500 },
            protection: { voltage_v: 1000, rating_a: 20, spd_type: 'T2' },
            accessory: { material: 'Aluminium', notes: '' },
        };
        form.setData({ ...form.data, category: cat, specs_json: defaults[cat] });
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
        router.get(routeUrl('catalog.index'), { search, category }, { preserveState: true });
    };

    const archive = (item: EquipmentItem) => {
        if (!window.confirm(`Archiver ${item.manufacturer} ${item.model} ?`)) return;
        router.delete(routeUrl('catalog.destroy', item.id));
    };

    const summarizeSpecs = (item: EquipmentItem): string => {
        const s = item.specs_json;
        if (item.category === 'pv_panel') {
            return `${s.power_wp ?? '?'} Wc · Voc ${s.voc_v ?? '?'} V · Vmpp ${s.vmpp_v ?? '?'} V · Isc ${s.isc_a ?? '?'} A`;
        }
        if (item.category === 'battery') {
            return `${s.chemistry ?? ''} · ${s.nominal_voltage_v ?? '?'} V · ${s.capacity_ah ?? '?'} Ah (${s.energy_kwh ?? '?'} kWh) · DoD ${s.max_dod_pct ?? '?'}%`;
        }
        if (item.category === 'inverter') {
            return `${s.rated_power_w ?? '?'} W (${s.phase_type === 'three_phase' ? '3P' : '1P'}) · MPPT ${s.mppt_min_v ?? '?'}-${s.mppt_max_v ?? '?'} V · Vdc max ${s.max_dc_voltage_v ?? '?'} V`;
        }
        return Object.entries(s)
            .slice(0, 4)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ');
    };

    return (
        <AppLayout
            title="Catalogue équipements"
            subtitle="Panneaux PV, batteries, onduleurs, régulateurs, câbles, protections & accessoires sourcés"
            actions={
                hasPermission(perms, 'catalog.manage') && (
                    <Button variant="accent" size="sm" onClick={openCreate}>
                        <Plus className="h-4 w-4" />
                        Ajouter un équipement
                    </Button>
                )
            }
        >
            <Head title="Catalogue matériel" />

            <Card className="p-4">
                <form onSubmit={applyFilters} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par fabricant, modèle, SKU ou référence fiche technique..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-amber-500 focus:outline-none"
                        />
                    </div>
                    <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                    >
                        <option value="">Toutes catégories</option>
                        {Object.entries(categoryLabels).map(([k, v]) => (
                            <option key={k} value={k}>
                                {v}
                            </option>
                        ))}
                    </select>
                    <Button type="submit" variant="secondary">
                        Filtrer
                    </Button>
                </form>
            </Card>

            <Card className="mt-5 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                            <tr>
                                <th className="px-5 py-3">Catégorie</th>
                                <th className="px-5 py-3">Fabricant & Modèle</th>
                                <th className="px-5 py-3">Spécifications clés</th>
                                <th className="px-5 py-3">Fiche & Source</th>
                                <th className="px-5 py-3 text-right">Prix réf. (USD)</th>
                                <th className="px-5 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {items.data.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                                        <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                                        Aucun équipement trouvé.
                                    </td>
                                </tr>
                            ) : (
                                items.data.map((item) => (
                                    <tr key={item.id} className="hover:bg-slate-50/70">
                                        <td className="px-5 py-3.5">
                                            <Badge tone="blue">{categoryLabels[item.category]}</Badge>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-center gap-2 font-medium text-slate-900">
                                                <span>
                                                    {item.manufacturer} — {item.model}
                                                </span>
                                                {item.is_demo && <DemoBadge />}
                                            </div>
                                            {item.sku && <div className="font-mono text-[11px] text-slate-400">{item.sku}</div>}
                                        </td>
                                        <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                                            {summarizeSpecs(item)}
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-slate-600">
                                            <div className="font-mono font-medium text-slate-800">{item.datasheet_reference}</div>
                                            <div className="max-w-xs truncate text-[11px] text-slate-500">{item.source_name}</div>
                                            <div className="mt-0.5 flex flex-wrap gap-2">
                                                {item.datasheet_url && (
                                                    <a
                                                        href={item.datasheet_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:underline"
                                                    >
                                                        Lien fiche <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                )}
                                                {item.datasheet_file_path && (
                                                    <a
                                                        href={routeUrl('catalog.datasheet', item.id)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline"
                                                    >
                                                        <FileText className="h-3 w-3" /> PDF joint
                                                    </a>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-800 tabular-nums">
                                            {item.unit_price_usd !== null ? `$${item.unit_price_usd.toFixed(2)}` : '—'}
                                            <div className="text-[10px] font-normal text-slate-400">/{item.unit_label}</div>
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            {hasPermission(perms, 'catalog.manage') && item.organization_id !== null && (
                                                <div className="inline-flex items-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openEdit(item)}
                                                        title="Modifier"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => archive(item)}
                                                        className="text-rose-600"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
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
            </Card>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? `Modifier ${editing.manufacturer} ${editing.model}` : 'Ajouter un équipement sourcé au catalogue'}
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
                            {Object.entries(categoryLabels).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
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
                            label="Référence fiche technique (obligatoire)"
                            required
                            value={form.data.datasheet_reference}
                            onChange={(e) => form.setData('datasheet_reference', e.target.value)}
                            error={form.errors.datasheet_reference}
                            placeholder="Ex. DS-JKM550M-72HL4-V-2025"
                        />
                        <InputField
                            label="Source de la donnée (obligatoire)"
                            required
                            value={form.data.source_name}
                            onChange={(e) => form.setData('source_name', e.target.value)}
                            error={form.errors.source_name}
                            placeholder="Ex. Fiche constructeur officielle / Distributeur agréé"
                        />
                        <InputField
                            label="URL fiche technique PDF"
                            type="url"
                            value={form.data.datasheet_url}
                            onChange={(e) => form.setData('datasheet_url', e.target.value)}
                            error={form.errors.datasheet_url}
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <InputField
                                label="Prix unitaire (USD)"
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
                            <label className="mb-1 block text-xs font-medium text-slate-700">
                                Joindre la fiche technique PDF (max 10 Mo, stockage privé sécurisé)
                            </label>
                            <input
                                type="file"
                                accept="application/pdf,.pdf"
                                onChange={(e) => form.setData('datasheet_file', e.target.files?.[0] ?? null)}
                                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 file:mr-3 file:rounded file:border-0 file:bg-slate-900 file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
                            />
                            {form.errors.datasheet_file && (
                                <p className="mt-1 text-xs font-medium text-rose-600">{form.errors.datasheet_file}</p>
                            )}
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 text-xs font-semibold text-slate-700 uppercase">
                            Caractéristiques techniques ({categoryLabels[form.data.category]})
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            {Object.entries(form.data.specs_json).map(([key, val]) => (
                                <InputField
                                    key={key}
                                    label={key}
                                    value={String(val ?? '')}
                                    onChange={(e) => updateSpec(key, e.target.value)}
                                    error={(form.errors as Record<string, string>)[`specs_json.${key}`]}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                        <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Enregistrer dans le catalogue
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
