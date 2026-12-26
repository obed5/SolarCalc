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
} from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import { normProfileDescription } from '@/lib/glossary';
import {
    AlertBanner,
    Badge,
    Button,
    Card,
    EmptyState,
    InputField,
    Modal,
    SelectField,
    Tabs,
    TextareaField,
} from '@/components/ui/Primitives';
import { BACKUP_STATUS_META, formatDate, formatDateTime, formatNumber } from '@/lib/format';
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
    lastAutomaticBackupAt: string | null;
}

export default function AdminIndex({
    organization,
    users,
    availableRoles,
    normProfiles,
    exchangeRates,
    activityLogs,
    backups,
    lastAutomaticBackupAt,
}: AdminProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const perms = auth.user?.permissions;
    const canManageSettings = hasPermission(perms, 'settings.manage');
    const canManageUsers = hasPermission(perms, 'users.manage');
    const canManageNorms = hasPermission(perms, 'norms.manage');
    const canManageBackups = hasPermission(perms, 'backups.manage');

    const backupIsLate =
        !lastAutomaticBackupAt || Date.now() - new Date(lastAutomaticBackupAt).getTime() > 48 * 3600 * 1000;

    const [tab, setTab] = useState<'org' | 'users' | 'norms' | 'logs' | 'backups'>('org');
    const [resetUser, setResetUser] = useState<AdminProps['users'][number] | null>(null);

    const passwordForm = useForm({ password: '' });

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
        edition_version: '2024',
        standard_reference: 'IEC 60364-5-52 / IEC 62548',
        applicability_scope: 'Installations BT <= 1000 V AC / 1500 V DC',
        limits_notes: 'Hypothèses de pose standard — validation bureau de contrôle requise',
        nominal_voltage_mono_v: '230',
        nominal_voltage_tri_v: '400',
        frequency_hz: '50',
        max_vdrop_dc_pct: '2',
        max_vdrop_ac_lighting_pct: '3',
        max_vdrop_ac_other_pct: '5',
        earth_touch_voltage_limit_v: '50',
    });

    const backupForm = useForm({ notes: 'Sauvegarde manuelle administrateur' });

    const tabs = [
        { key: 'org', label: 'Organisation & Devises', icon: Building2 },
        { key: 'users', label: 'Utilisateurs & Rôles', icon: Users, badge: <Badge tone="neutral">{users.length}</Badge> },
        { key: 'norms', label: 'Normes IEC par pays', icon: ShieldCheck, badge: <Badge tone="neutral">{normProfiles.length}</Badge> },
        { key: 'logs', label: "Journal d'activité", icon: Activity },
        ...(canManageBackups ? [{ key: 'backups', label: 'Sauvegardes MySQL', icon: DatabaseBackup }] : []),
    ];

    const submitPasswordReset = (e: React.FormEvent) => {
        e.preventDefault();
        if (!resetUser) return;
        passwordForm.patch(routeUrl('admin.users.update', resetUser.id), {
            onSuccess: () => {
                setResetUser(null);
                passwordForm.reset();
            },
        });
    };

    return (
        <AppLayout
            title="Administration"
            subtitle="Paramètres organisation, taux USD/CDF, normes IEC versionnées, utilisateurs, journal d'activité et sauvegardes MySQL"
        >
            <Head title="Administration" />

            <Tabs
                tabs={tabs}
                activeKey={tab}
                onChange={(k) => setTab(k as typeof tab)}
                className="mb-6"
            />

            {tab === 'org' && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="p-5" accentTop>
                        <h2 className="font-heading text-sm font-semibold text-text">Paramètres de l&apos;organisation</h2>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                orgForm.put(routeUrl('admin.organization.update'));
                            }}
                            className="mt-4 space-y-3"
                        >
                            <InputField
                                label="Nom"
                                required
                                disabled={!canManageSettings}
                                value={orgForm.data.name}
                                onChange={(e) => orgForm.setData('name', e.target.value)}
                                error={orgForm.errors.name}
                            />
                            <div className="grid gap-3 sm:grid-cols-2">
                                <InputField
                                    label="Raison sociale"
                                    disabled={!canManageSettings}
                                    value={orgForm.data.legal_name}
                                    onChange={(e) => orgForm.setData('legal_name', e.target.value)}
                                />
                                <InputField
                                    label="ID Fiscal / RCCM"
                                    disabled={!canManageSettings}
                                    value={orgForm.data.tax_id}
                                    onChange={(e) => orgForm.setData('tax_id', e.target.value)}
                                />
                                <InputField
                                    label="Code pays (ISO-2)"
                                    required
                                    disabled={!canManageSettings}
                                    value={orgForm.data.country_code}
                                    onChange={(e) => orgForm.setData('country_code', e.target.value.toUpperCase())}
                                />
                                <SelectField
                                    label="Devise par défaut"
                                    disabled={!canManageSettings}
                                    value={orgForm.data.default_currency}
                                    onChange={(e) => orgForm.setData('default_currency', e.target.value as 'USD' | 'CDF')}
                                >
                                    <option value="USD">USD ($)</option>
                                    <option value="CDF">CDF</option>
                                </SelectField>
                            </div>
                            <SelectField
                                label="Profil normatif par défaut"
                                hint={
                                    orgForm.data.default_norm_profile_id
                                        ? normProfileDescription(normProfiles.find((n) => String(n.id) === String(orgForm.data.default_norm_profile_id)))
                                        : 'Profil proposé par défaut à la création des projets. Il fixe les normes et les limites de calcul.'
                                }
                                disabled={!canManageSettings}
                                value={orgForm.data.default_norm_profile_id}
                                onChange={(e) => orgForm.setData('default_norm_profile_id', e.target.value)}
                                error={orgForm.errors.default_norm_profile_id}
                            >
                                <option value="">— Aucun profil par défaut —</option>
                                {normProfiles.map((n) => (
                                    <option key={n.id} value={n.id}>
                                        {n.code} — {n.name}
                                    </option>
                                ))}
                            </SelectField>
                            <InputField
                                label="Adresse"
                                disabled={!canManageSettings}
                                value={orgForm.data.address}
                                onChange={(e) => orgForm.setData('address', e.target.value)}
                            />
                            {canManageSettings && (
                                <Button type="submit" variant="primary" loading={orgForm.processing}>
                                    Enregistrer les paramètres
                                </Button>
                            )}
                        </form>
                    </Card>

                    <Card className="p-5">
                        <h2 className="font-heading text-sm font-semibold text-text">Taux de change USD → CDF</h2>
                        {canManageSettings ? (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    rateForm.post(routeUrl('admin.exchange-rates.store'));
                                }}
                                className="mt-4 grid gap-3 sm:grid-cols-3"
                            >
                                <InputField
                                    label="1 USD en CDF"
                                    type="number"
                                    step="1"
                                    required
                                    value={rateForm.data.rate}
                                    onChange={(e) => rateForm.setData('rate', e.target.value)}
                                    error={rateForm.errors.rate}
                                />
                                <InputField
                                    label="Date d'effet"
                                    type="date"
                                    required
                                    value={rateForm.data.effective_date}
                                    onChange={(e) => rateForm.setData('effective_date', e.target.value)}
                                />
                                <InputField
                                    label="Source"
                                    value={rateForm.data.source_note}
                                    onChange={(e) => rateForm.setData('source_note', e.target.value)}
                                />
                                <div className="sm:col-span-3">
                                    <Button type="submit" variant="accent" loading={rateForm.processing}>
                                        <Plus className="h-4 w-4" /> Enregistrer le taux
                                    </Button>
                                </div>
                            </form>
                        ) : (
                            <AlertBanner tone="info" className="mt-4">
                                Lecture seule : la mise à jour des taux de change requiert le droit <code>settings.manage</code>.
                            </AlertBanner>
                        )}
                        <div className="mt-4 divide-y divide-border text-xs">
                            {exchangeRates.length === 0 ? (
                                <div className="py-6 text-center text-muted">Aucun taux enregistré.</div>
                            ) : (
                                exchangeRates.map((r) => (
                                    <div key={r.id} className="flex items-center justify-between py-2">
                                        <span className="font-mono font-semibold text-text tabular-nums">
                                            1 USD = {formatNumber(r.rate, 0)} CDF
                                        </span>
                                        <span className="text-muted">
                                            {formatDate(r.effective_date)} · {r.source_note ?? ''}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>
                </div>
            )}

            {tab === 'users' && (
                <div className="grid gap-6 lg:grid-cols-3">
                    <Card className="overflow-hidden lg:col-span-2" accentTop>
                        <div className="border-b border-border px-5 py-3.5 font-heading text-sm font-semibold text-text">
                            Membres de l&apos;organisation ({users.length})
                        </div>
                        <div className="divide-y divide-border">
                            {users.length === 0 ? (
                                <div className="p-6">
                                    <EmptyState
                                        icon={Users}
                                        title="Aucun membre"
                                        description="Créez des comptes utilisateurs pour collaborer avec des rôles RBAC distincts."
                                    />
                                </div>
                            ) : (
                                users.map((u) => {
                                    const currentRole = u.roles[0]?.name ?? 'viewer';
                                    const isSelf = u.id === auth.user?.id;
                                    return (
                                        <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                                            <div>
                                                <div className="flex items-center gap-2 font-semibold text-text">
                                                    <span>{u.name}</span>
                                                    {isSelf && <Badge tone="primary">Vous</Badge>}
                                                    <Badge tone={u.is_active ? 'success' : 'danger'}>
                                                        {u.is_active ? 'Actif' : 'Désactivé'}
                                                    </Badge>
                                                </div>
                                                <div className="text-muted">
                                                    {u.email} · {u.job_title ?? '—'}
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {canManageUsers && availableRoles[currentRole] ? (
                                                    <>
                                                        <select
                                                            aria-label={`Rôle de ${u.name}`}
                                                            disabled={isSelf}
                                                            value={currentRole}
                                                            onChange={(e) =>
                                                                router.patch(routeUrl('admin.users.update', u.id), {
                                                                    role: e.target.value,
                                                                })
                                                            }
                                                            className="min-h-[34px] rounded border border-border-strong bg-surface px-2 py-1 text-xs text-text disabled:bg-surface-raised disabled:text-muted"
                                                        >
                                                            {Object.entries(availableRoles).map(([k, label]) => (
                                                                <option key={k} value={k}>
                                                                    {label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        {!isSelf && (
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
                                                        )}
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            title="Réinitialiser le mot de passe"
                                                            aria-label={`Réinitialiser le mot de passe de ${u.name}`}
                                                            onClick={() => {
                                                                passwordForm.reset();
                                                                passwordForm.clearErrors();
                                                                setResetUser(u);
                                                            }}
                                                        >
                                                            <KeyRound className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </>
                                                ) : (
                                                    u.roles.map((r) => (
                                                        <Badge key={r.id} tone="info">
                                                            {availableRoles[r.name] ?? r.name}
                                                        </Badge>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </Card>

                    {canManageUsers && (
                        <Card className="p-5">
                            <h3 className="font-heading text-sm font-semibold text-text">Nouvel utilisateur</h3>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    userForm.post(routeUrl('admin.users.store'), { onSuccess: () => userForm.reset() });
                                }}
                                className="mt-4 space-y-3"
                            >
                                <InputField
                                    label="Nom complet"
                                    required
                                    value={userForm.data.name}
                                    onChange={(e) => userForm.setData('name', e.target.value)}
                                    error={userForm.errors.name}
                                />
                                <InputField
                                    label="E-mail"
                                    type="email"
                                    required
                                    value={userForm.data.email}
                                    onChange={(e) => userForm.setData('email', e.target.value)}
                                    error={userForm.errors.email}
                                />
                                <InputField
                                    label="Fonction"
                                    value={userForm.data.job_title}
                                    onChange={(e) => userForm.setData('job_title', e.target.value)}
                                />
                                <SelectField
                                    label="Rôle RBAC"
                                    value={userForm.data.role}
                                    onChange={(e) => userForm.setData('role', e.target.value)}
                                >
                                    {Object.entries(availableRoles).map(([k, label]) => (
                                        <option key={k} value={k}>
                                            {label}
                                        </option>
                                    ))}
                                </SelectField>
                                <InputField
                                    label="Mot de passe initial"
                                    type="password"
                                    required
                                    value={userForm.data.password}
                                    onChange={(e) => userForm.setData('password', e.target.value)}
                                    error={userForm.errors.password}
                                    hint="Minimum 8 caractères"
                                />
                                <Button type="submit" variant="primary" loading={userForm.processing} className="w-full">
                                    Créer l&apos;utilisateur
                                </Button>
                            </form>
                        </Card>
                    )}
                </div>
            )}

            {tab === 'norms' && (
                <div className="grid gap-6 lg:grid-cols-3">
                    <Card className="overflow-hidden lg:col-span-2" accentTop>
                        <div className="border-b border-border px-5 py-3.5 font-heading text-sm font-semibold text-text">
                            Profils normatifs actifs ({normProfiles.length})
                        </div>
                        <div className="divide-y divide-border text-xs">
                            {normProfiles.length === 0 ? (
                                <div className="p-6">
                                    <EmptyState
                                        icon={ShieldCheck}
                                        title="Aucun profil normatif"
                                        description="Définissez au moins un contexte normatif (IEC 60364, NF C 15-100, etc.) pour encadrer les chutes de tension et protections."
                                    />
                                </div>
                            ) : (
                                normProfiles.map((n) => (
                                    <div key={n.id} className="px-5 py-3.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-mono font-semibold text-primary">
                                                {n.code} — {n.name}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                {n.edition_version && <Badge tone="info">Éd. {n.edition_version}</Badge>}
                                                <Badge tone="neutral">{n.country_code}</Badge>
                                            </div>
                                        </div>
                                        <div className="mt-1 text-text">{n.standard_reference}</div>
                                        <div className="mt-1 font-mono text-[11px] text-muted">
                                            {n.nominal_voltage_mono_v}V/{n.nominal_voltage_tri_v}V {n.frequency_hz}Hz · ΔU max DC {n.max_vdrop_dc_pct}% / Écl {n.max_vdrop_ac_lighting_pct}% / AC {n.max_vdrop_ac_other_pct}%
                                        </div>
                                        {n.applicability_scope && (
                                            <div className="mt-1 text-[11px] text-muted">Périmètre : {n.applicability_scope}</div>
                                        )}
                                        {n.limits_notes && (
                                            <div className="mt-0.5 text-[11px] text-warning">Limites : {n.limits_notes}</div>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>

                    {canManageNorms && (
                        <Card className="p-5">
                            <h3 className="font-heading text-sm font-semibold text-text">Créer un profil normatif</h3>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    normForm.post(routeUrl('admin.norm-profiles.store'), { onSuccess: () => normForm.reset() });
                                }}
                                className="mt-3 space-y-3"
                            >
                                <div className="grid grid-cols-2 gap-2">
                                    <InputField
                                        label="Code unique"
                                        required
                                        value={normForm.data.code}
                                        onChange={(e) => normForm.setData('code', e.target.value)}
                                        error={normForm.errors.code}
                                        placeholder="Ex. SN-IEC"
                                    />
                                    <InputField
                                        label="Édition / Version"
                                        value={normForm.data.edition_version}
                                        onChange={(e) => normForm.setData('edition_version', e.target.value)}
                                        placeholder="2024"
                                    />
                                </div>
                                <InputField
                                    label="Libellé"
                                    required
                                    value={normForm.data.name}
                                    onChange={(e) => normForm.setData('name', e.target.value)}
                                    error={normForm.errors.name}
                                />
                                <InputField
                                    label="Code pays (ISO-2)"
                                    required
                                    value={normForm.data.country_code}
                                    onChange={(e) => normForm.setData('country_code', e.target.value.toUpperCase())}
                                />
                                <InputField
                                    label="Référence IEC / Locale"
                                    required
                                    value={normForm.data.standard_reference}
                                    onChange={(e) => normForm.setData('standard_reference', e.target.value)}
                                />
                                <InputField
                                    label="Domaine d'applicabilité"
                                    value={normForm.data.applicability_scope}
                                    onChange={(e) => normForm.setData('applicability_scope', e.target.value)}
                                />
                                <TextareaField
                                    label="Limites & hypothèses normatives"
                                    rows={2}
                                    value={normForm.data.limits_notes}
                                    onChange={(e) => normForm.setData('limits_notes', e.target.value)}
                                />
                                <div className="grid grid-cols-3 gap-2">
                                    <InputField
                                        label="ΔU DC %"
                                        type="number"
                                        step="0.5"
                                        value={normForm.data.max_vdrop_dc_pct}
                                        onChange={(e) => normForm.setData('max_vdrop_dc_pct', e.target.value)}
                                    />
                                    <InputField
                                        label="ΔU Écl %"
                                        type="number"
                                        step="0.5"
                                        value={normForm.data.max_vdrop_ac_lighting_pct}
                                        onChange={(e) => normForm.setData('max_vdrop_ac_lighting_pct', e.target.value)}
                                    />
                                    <InputField
                                        label="ΔU AC %"
                                        type="number"
                                        step="0.5"
                                        value={normForm.data.max_vdrop_ac_other_pct}
                                        onChange={(e) => normForm.setData('max_vdrop_ac_other_pct', e.target.value)}
                                    />
                                </div>
                                <Button type="submit" variant="primary" loading={normForm.processing} className="w-full">
                                    Ajouter la norme
                                </Button>
                            </form>
                        </Card>
                    )}
                </div>
            )}

            {tab === 'logs' && (
                <Card className="overflow-hidden" accentTop>
                    <div className="border-b border-border px-5 py-3.5 font-heading text-sm font-semibold text-text">
                        Journal d&apos;activité récent ({activityLogs.length})
                    </div>
                    <div className="divide-y divide-border text-xs">
                        {activityLogs.length === 0 ? (
                            <div className="p-6">
                                <EmptyState
                                    icon={Activity}
                                    title="Aucune activité journalisée"
                                    description="Les actions d'étude, modifications de projets et exports apparaîtront ici."
                                />
                            </div>
                        ) : (
                            activityLogs.map((l) => (
                                <div key={l.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3">
                                    <div>
                                        <div className="font-medium text-text">{l.description}</div>
                                        <div className="text-[11px] text-muted">
                                            {l.user?.name ?? 'Système'} · {formatDateTime(l.created_at)}
                                        </div>
                                    </div>
                                    <Badge tone="neutral" className="font-mono">
                                        {l.action}
                                    </Badge>
                                </div>
                            ))
                        )}
                    </div>
                </Card>
            )}

            {tab === 'backups' && canManageBackups && (
                <Card className="p-5" accentTop>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                        <div>
                            <h2 className="font-heading text-sm font-semibold text-text">Sauvegardes (base et fichiers)</h2>
                            <p className="text-xs text-muted">
                                Archive ZIP de la base et des fichiers importés, avec son empreinte SHA-256.
                            </p>
                        </div>
                        <Button
                            variant="accent"
                            loading={backupForm.processing}
                            onClick={() => backupForm.post(routeUrl('admin.backups.store'))}
                        >
                            <DatabaseBackup className="h-4 w-4" />
                            Lancer une sauvegarde
                        </Button>
                    </div>
                    <div className="mt-4">
                        <AlertBanner tone={backupIsLate ? 'warning' : 'success'}>
                            {lastAutomaticBackupAt
                                ? `Dernière sauvegarde automatique réussie : ${formatDateTime(lastAutomaticBackupAt)}.`
                                : 'Aucune sauvegarde automatique réussie pour le moment.'}
                            {backupIsLate && ' Vérifiez que la tâche planifiée est active et que MySQL est démarré.'}
                        </AlertBanner>
                    </div>
                    <div className="mt-4 divide-y divide-border text-xs">
                        {backups.length === 0 ? (
                            <EmptyState
                                icon={DatabaseBackup}
                                title="Aucune sauvegarde enregistrée"
                                description="Déclenchez une sauvegarde manuelle chiffrée en empreinte SHA-256 pour sécuriser votre base MySQL."
                            />
                        ) : (
                            backups.map((b) => {
                                const st = BACKUP_STATUS_META[b.status] ?? { label: b.status, tone: 'neutral' as const };
                                return (
                                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                                        <div>
                                            <div className="font-mono font-semibold text-text">{b.file_path}</div>
                                            <div className="text-[11px] text-muted">
                                                <span className="font-mono">{formatNumber(b.file_size_bytes / 1024, 1)} Ko</span> · SHA-256 :{' '}
                                                <span className="font-mono">{b.sha256_checksum ? `${b.sha256_checksum.slice(0, 16)}…` : '—'}</span> ·{' '}
                                                {formatDateTime(b.created_at)}
                                                {b.notes ? ` · ${b.notes}` : ''}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Badge tone={st.tone}>{st.label}</Badge>
                                            {b.status === 'completed' && (
                                                <a href={routeUrl('admin.backups.download', b.id)}>
                                                    <Button variant="secondary" size="sm">
                                                        <Download className="h-3.5 w-3.5" /> ZIP
                                                    </Button>
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </Card>
            )}

            {/* Accessible Password Reset Modal (replaces window.prompt) */}
            <Modal
                open={Boolean(resetUser)}
                onClose={() => setResetUser(null)}
                title="Réinitialiser le mot de passe"
                subtitle={resetUser ? `Compte : ${resetUser.name} (${resetUser.email})` : undefined}
                maxWidth="max-w-md"
            >
                <form onSubmit={submitPasswordReset} className="space-y-4">
                    <AlertBanner tone="warning">
                        Les sessions actives de cet utilisateur seront révoquées immédiatement après changement.
                    </AlertBanner>
                    <InputField
                        label="Nouveau mot de passe"
                        type="password"
                        required
                        minLength={8}
                        value={passwordForm.data.password}
                        onChange={(e) => passwordForm.setData('password', e.target.value)}
                        error={passwordForm.errors.password}
                        hint="Minimum 8 caractères"
                    />
                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="secondary" onClick={() => setResetUser(null)}>
                            Annuler
                        </Button>
                        <Button type="submit" variant="primary" loading={passwordForm.processing}>
                            Mettre à jour le mot de passe
                        </Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
