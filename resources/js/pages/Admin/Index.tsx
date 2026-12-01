import React, { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    Building2,
    DatabaseBackup,
    Download,
    KeyRound,
    Plus,
    ShieldCheck,
    Users,
} from 'lucide-react';
import AppLayout from '@/layouts/AppLayout';
import { Badge, Button, Card, InputField, SelectField } from '@/components/ui/Primitives';
import type { ActivityLogItem, NormProfile, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface AdminProps {
    organization: {
        id: number;
        name: string;
        legal_name: string | null;
        tax_id: string | null;
        country_code: string;
        default_currency: 'USD' | 'CDF';
        default_norm_profile_id: number | null;
        address: string | null;
        phone: string | null;
        email: string | null;
    } | null;
    users: Array<{
        id: number;
        name: string;
        email: string;
        job_title: string | null;
        is_active: boolean;
        roles: Array<{ id: number; name: string }>;
    }>;
    availableRoles: Record<string, string>;
    normProfiles: NormProfile[];
    exchangeRates: Array<{
        id: number;
        rate: number;
        effective_date: string;
        source_note: string | null;
    }>;
    activityLogs: ActivityLogItem[];
    backups: Array<{
        id: number;
        file_path: string;
        file_size_bytes: number;
        sha256_checksum: string | null;
        status: string;
        notes: string | null;
        created_at: string;
    }>;
}

export default function AdminIndex({
    organization,
    users,
    availableRoles,
    normProfiles,
    exchangeRates,
    activityLogs,
    backups,
}: AdminProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const [tab, setTab] = useState<'org' | 'users' | 'norms' | 'logs' | 'backups'>('org');

    const orgForm = useForm({
        name: organization?.name ?? '',
        legal_name: organization?.legal_name ?? '',
        tax_id: organization?.tax_id ?? '',
        country_code: organization?.country_code ?? 'CD',
        default_currency: (organization?.default_currency ?? 'USD') as 'USD' | 'CDF',
        default_norm_profile_id: organization?.default_norm_profile_id ? String(organization.default_norm_profile_id) : '',
        address: organization?.address ?? '',
        phone: organization?.phone ?? '',
        email: organization?.email ?? '',
    });

    const rateForm = useForm({
        rate: String(exchangeRates[0]?.rate ?? 2850),
        effective_date: new Date().toISOString().slice(0, 10),
        source_note: 'Taux commercial du jour',
    });

    const userForm = useForm({
        name: '',
        email: '',
        job_title: '',
        role: 'engineer',
        password: '',
    });

    const normForm = useForm({
        code: '',
        name: '',
        country_code: 'CD',
        standard_reference: 'IEC 60364-5-52 / IEC 62548',
        nominal_voltage_mono_v: '230',
        nominal_voltage_tri_v: '400',
        frequency_hz: '50',
        max_vdrop_dc_pct: '2',
        max_vdrop_ac_lighting_pct: '3',
        max_vdrop_ac_other_pct: '5',
        earth_touch_voltage_limit_v: '50',
    });

    const backupForm = useForm({ notes: 'Sauvegarde manuelle administrateur' });

    return (
        <AppLayout
            title="Administration"
            subtitle="Paramètres organisation, taux USD/CDF, normes IEC par pays, utilisateurs, journal d'activité et sauvegardes MySQL"
        >
            <Head title="Administration" />

            <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                {[
                    { id: 'org' as const, label: 'Organisation & Devises', icon: Building2 },
                    { id: 'users' as const, label: 'Utilisateurs & Rôles', icon: Users },
                    { id: 'norms' as const, label: 'Normes IEC par pays', icon: ShieldCheck },
                    { id: 'logs' as const, label: "Journal d'activité", icon: Activity },
                    ...(hasPermission(perms, 'backups.manage')
                        ? [{ id: 'backups' as const, label: 'Sauvegardes MySQL', icon: DatabaseBackup }]
                        : []),
                ].map((t) => {
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                                tab === t.id
                                    ? 'bg-slate-900 text-amber-300'
                                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {t.label}
                        </button>
                    );
                })}
            </div>

            {tab === 'org' && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="p-5">
                        <h2 className="text-sm font-semibold text-slate-900">Paramètres de l&apos;organisation</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                orgForm.put(routeUrl('admin.organization.update'));
                            }}
                            className="mt-4 space-y-3"
                        >
                            <InputField label="Nom" required value={orgForm.data.name} onChange={(e) => orgForm.setData('name', e.target.value)} />
                            <div className="grid gap-3 sm:grid-cols-2">
                                <InputField label="Raison sociale" value={orgForm.data.legal_name} onChange={(e) => orgForm.setData('legal_name', e.target.value)} />
                                <InputField label="ID Fiscal / RCCM" value={orgForm.data.tax_id} onChange={(e) => orgForm.setData('tax_id', e.target.value)} />
                                <InputField label="Code pays (ISO-2)" required value={orgForm.data.country_code} onChange={(e) => orgForm.setData('country_code', e.target.value.toUpperCase())} />
                                <SelectField label="Devise par défaut" value={orgForm.data.default_currency} onChange={(e) => orgForm.setData('default_currency', e.target.value as 'USD' | 'CDF')}>
                                    <option value="USD">USD ($)</option>
                                    <option value="CDF">CDF</option>
                                </SelectField>
                            </div>
                            <InputField label="Adresse" value={orgForm.data.address} onChange={(e) => orgForm.setData('address', e.target.value)} />
                            <Button type="submit" variant="primary" disabled={orgForm.processing}>
                                Enregistrer les paramètres
                            </Button>
                        </form>
                    </Card>

                    <Card className="p-5">
                        <h2 className="text-sm font-semibold text-slate-900">Taux de change USD → CDF</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                rateForm.post(routeUrl('admin.exchange-rates.store'));
                            }}
                            className="mt-4 grid gap-3 sm:grid-cols-3"
                        >
                            <InputField label="1 USD en CDF" type="number" step="1" required value={rateForm.data.rate} onChange={(e) => rateForm.setData('rate', e.target.value)} />
                            <InputField label="Date d'effet" type="date" required value={rateForm.data.effective_date} onChange={(e) => rateForm.setData('effective_date', e.target.value)} />
                            <InputField label="Source" value={rateForm.data.source_note} onChange={(e) => rateForm.setData('source_note', e.target.value)} />
                            <div className="sm:col-span-3">
                                <Button type="submit" variant="accent" disabled={rateForm.processing}>
                                    <Plus className="h-4 w-4" /> Enregistrer le taux
                                </Button>
                            </div>
                        </form>
                        <div className="mt-4 divide-y divide-slate-100 text-xs">
                            {exchangeRates.map((r) => (
                                <div key={r.id} className="flex items-center justify-between py-2">
                                    <span className="font-mono font-semibold text-slate-900">1 USD = {r.rate} CDF</span>
                                    <span className="text-slate-500">{r.effective_date} · {r.source_note ?? ''}</span>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>
            )}

            {tab === 'users' && (
                <div className="grid gap-6 lg:grid-cols-3">
                    <Card className="overflow-hidden lg:col-span-2">
                        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
                            Membres de l&apos;organisation ({users.length})
                        </div>
                        <div className="divide-y divide-slate-100">
                            {users.map((u) => {
                                const currentRole = u.roles[0]?.name ?? 'viewer';
                                const canManage = hasPermission(perms, 'users.manage');
                                return (
                                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                                        <div>
                                            <div className="flex items-center gap-2 font-semibold text-slate-900">
                                                <span>{u.name}</span>
                                                <Badge tone={u.is_active ? 'emerald' : 'rose'}>
                                                    {u.is_active ? 'Actif' : 'Désactivé'}
                                                </Badge>
                                            </div>
                                            <div className="text-slate-500">{u.email} · {u.job_title ?? '—'}</div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {canManage && availableRoles[currentRole] ? (
                                                <>
                                                    <select
                                                        value={currentRole}
                                                        onChange={(e) =>
                                                            router.patch(routeUrl('admin.users.update', u.id), {
                                                                role: e.target.value,
                                                            })
                                                        }
                                                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                                    >
                                                        {Object.entries(availableRoles).map(([k, label]) => (
                                                            <option key={k} value={k}>
                                                                {label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        onClick={() =>
                                                            router.patch(routeUrl('admin.users.update', u.id), {
                                                                is_active: !u.is_active,
                                                            })
                                                        }
                                                    >
                                                        {u.is_active ? 'Désactiver' : 'Activer'}
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        title="Réinitialiser mot de passe"
                                                        onClick={() => {
                                                            const pwd = window.prompt(`Nouveau mot de passe (min 8 car.) pour ${u.email} :`);
                                                            if (!pwd || pwd.length < 8) return;
                                                            router.patch(routeUrl('admin.users.update', u.id), { password: pwd });
                                                        }}
                                                    >
                                                        <KeyRound className="h-3.5 w-3.5" />
                                                    </Button>
                                                </>
                                            ) : (
                                                u.roles.map((r) => (
                                                    <Badge key={r.id} tone="blue">{availableRoles[r.name] ?? r.name}</Badge>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>

                    {hasPermission(perms, 'users.manage') && (
                        <Card className="p-5">
                            <h3 className="text-sm font-semibold text-slate-900">Nouvel utilisateur</h3>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    userForm.post(routeUrl('admin.users.store'), { onSuccess: () => userForm.reset() });
                                }}
                                className="mt-4 space-y-3"
                            >
                                <InputField label="Nom complet" required value={userForm.data.name} onChange={(e) => userForm.setData('name', e.target.value)} error={userForm.errors.name} />
                                <InputField label="E-mail" type="email" required value={userForm.data.email} onChange={(e) => userForm.setData('email', e.target.value)} error={userForm.errors.email} />
                                <InputField label="Fonction" value={userForm.data.job_title} onChange={(e) => userForm.setData('job_title', e.target.value)} />
                                <SelectField label="Rôle RBAC" value={userForm.data.role} onChange={(e) => userForm.setData('role', e.target.value)}>
                                    {Object.entries(availableRoles).map(([k, label]) => (
                                        <option key={k} value={k}>{label}</option>
                                    ))}
                                </SelectField>
                                <InputField label="Mot de passe initial" type="password" required value={userForm.data.password} onChange={(e) => userForm.setData('password', e.target.value)} error={userForm.errors.password} />
                                <Button type="submit" variant="primary" disabled={userForm.processing} className="w-full">
                                    Créer l&apos;utilisateur
                                </Button>
                            </form>
                        </Card>
                    )}
                </div>
            )}

            {tab === 'norms' && (
                <div className="grid gap-6 lg:grid-cols-3">
                    <Card className="overflow-hidden lg:col-span-2">
                        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
                            Profils normatifs actifs ({normProfiles.length})
                        </div>
                        <div className="divide-y divide-slate-100 text-xs">
                            {normProfiles.map((n) => (
                                <div key={n.id} className="px-5 py-3.5">
                                    <div className="flex items-center justify-between">
                                        <span className="font-mono font-semibold text-amber-700">{n.code} — {n.name}</span>
                                        <Badge tone="slate">{n.country_code}</Badge>
                                    </div>
                                    <div className="mt-1 text-slate-500">{n.standard_reference}</div>
                                    <div className="mt-1 font-mono text-[11px] text-slate-600">
                                        {n.nominal_voltage_mono_v}V/{n.nominal_voltage_tri_v}V {n.frequency_hz}Hz · ΔU max DC {n.max_vdrop_dc_pct}% / Écl {n.max_vdrop_ac_lighting_pct}% / AC {n.max_vdrop_ac_other_pct}%
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {hasPermission(perms, 'norms.manage') && (
                        <Card className="p-5">
                            <h3 className="text-sm font-semibold text-slate-900">Créer un profil normatif</h3>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    normForm.post(routeUrl('admin.norm-profiles.store'), { onSuccess: () => normForm.reset() });
                                }}
                                className="mt-3 space-y-3"
                            >
                                <InputField label="Code" required value={normForm.data.code} onChange={(e) => normForm.setData('code', e.target.value)} placeholder="Ex. SN-IEC" />
                                <InputField label="Libellé" required value={normForm.data.name} onChange={(e) => normForm.setData('name', e.target.value)} />
                                <InputField label="Code pays (ISO-2)" required value={normForm.data.country_code} onChange={(e) => normForm.setData('country_code', e.target.value.toUpperCase())} />
                                <InputField label="Référence IEC / Locale" required value={normForm.data.standard_reference} onChange={(e) => normForm.setData('standard_reference', e.target.value)} />
                                <div className="grid grid-cols-3 gap-2">
                                    <InputField label="ΔU DC %" type="number" step="0.5" value={normForm.data.max_vdrop_dc_pct} onChange={(e) => normForm.setData('max_vdrop_dc_pct', e.target.value)} />
                                    <InputField label="ΔU Écl %" type="number" step="0.5" value={normForm.data.max_vdrop_ac_lighting_pct} onChange={(e) => normForm.setData('max_vdrop_ac_lighting_pct', e.target.value)} />
                                    <InputField label="ΔU AC %" type="number" step="0.5" value={normForm.data.max_vdrop_ac_other_pct} onChange={(e) => normForm.setData('max_vdrop_ac_other_pct', e.target.value)} />
                                </div>
                                <Button type="submit" variant="primary" disabled={normForm.processing} className="w-full">
                                    Ajouter la norme
                                </Button>
                            </form>
                        </Card>
                    )}
                </div>
            )}

            {tab === 'logs' && (
                <Card className="overflow-hidden">
                    <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
                        Journal d&apos;activité récent ({activityLogs.length})
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                        {activityLogs.map((l) => (
                            <div key={l.id} className="flex items-center justify-between gap-4 px-5 py-3">
                                <div>
                                    <div className="font-medium text-slate-900">{l.description}</div>
                                    <div className="text-[11px] text-slate-400">
                                        {l.user?.name ?? 'Système'} · {new Date(l.created_at).toLocaleString('fr-FR')}
                                    </div>
                                </div>
                                <span className="font-mono text-[11px] text-slate-500">{l.action}</span>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {tab === 'backups' && hasPermission(perms, 'backups.manage') && (
                <Card className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">Sauvegardes MySQL (ZIP + SHA-256)</h2>
                            <p className="text-xs text-slate-500">Dump transactionnel `--single-transaction` compressé et vérifié par empreinte cryptographique.</p>
                        </div>
                        <Button
                            variant="accent"
                            disabled={backupForm.processing}
                            onClick={() => backupForm.post(routeUrl('admin.backups.store'))}
                        >
                            <DatabaseBackup className="h-4 w-4" />
                            {backupForm.processing ? 'Sauvegarde en cours...' : 'Lancer une sauvegarde MySQL'}
                        </Button>
                    </div>
                    <div className="mt-4 divide-y divide-slate-100 text-xs">
                        {backups.length === 0 ? (
                            <div className="py-8 text-center text-slate-500">Aucune sauvegarde enregistrée.</div>
                        ) : (
                            backups.map((b) => (
                                <div key={b.id} className="flex items-center justify-between gap-4 py-3">
                                    <div>
                                        <div className="font-mono font-semibold text-slate-900">{b.file_path}</div>
                                        <div className="text-[11px] text-slate-500">
                                            {(b.file_size_bytes / 1024).toFixed(1)} Ko · SHA-256 : {b.sha256_checksum ? `${b.sha256_checksum.slice(0, 16)}…` : '—'} · {b.notes}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Badge tone={b.status === 'completed' ? 'emerald' : 'rose'}>{b.status}</Badge>
                                        {b.status === 'completed' && (
                                            <a href={routeUrl('admin.backups.download', b.id)}>
                                                <Button variant="secondary" size="sm">
                                                    <Download className="h-3.5 w-3.5" /> ZIP
                                                </Button>
                                            </a>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </Card>
            )}
        </AppLayout>
    );
}
