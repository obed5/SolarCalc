import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Lock, Mail, ShieldAlert, Sun, Zap } from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { AlertBanner, Button, CheckboxField, InputField } from '@/components/ui/Primitives';

export default function Login({ status }: { status?: string }) {
    const { app, flash } = usePage<SharedPageProps>().props;
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/login');
    };

    const fillDemo = (email: string) => {
        setData({ email, password: 'SolarCalc2026!', remember: true });
    };

    return (
        <>
            <Head title="Connexion" />
            <div className="flex min-h-screen bg-bg text-text">
                {/* Left Technical Cartouche Panel */}
                <div className="bg-tech-grid-dark relative hidden w-1/2 flex-col justify-between border-r border-sidebar-border p-12 text-sidebar-text lg:flex">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded bg-accent text-white">
                            <Sun className="h-6 w-6" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="font-heading text-xl font-bold tracking-tight">SolarCalc</div>
                            <div className="font-mono text-xs text-sidebar-muted">
                                Ingénierie Photovoltaïque &amp; Conception Électrique
                            </div>
                        </div>
                    </div>

                    <div className="max-w-lg space-y-6">
                        <div className="inline-flex items-center gap-2 rounded border border-sidebar-border bg-sidebar-surface px-3 py-1 font-mono text-xs text-accent">
                            POSTE DE TRAVAIL TECHNIQUE · IEC 60364 / 62548
                        </div>
                        <h2 className="font-heading text-3xl leading-tight font-bold tracking-tight">
                            Dimensionnement solaire rigoureux, calculs IEC traçables et conception de schémas.
                        </h2>
                        <p className="text-sm leading-relaxed text-sidebar-muted">
                            Plateforme modulaire conçue pour l&apos;usage personnel et les bureaux d&apos;études :
                            bilans énergétiques, champ PV, batteries, régulateurs MPPT/PWM, compatibilité onduleurs/BMS,
                            calculs électriques autonomes, schémas vectoriels et devis USD/CDF.
                        </p>
                        <div className="grid grid-cols-3 gap-3 pt-2">
                            <div className="rounded border border-sidebar-border border-t-2 border-t-accent bg-sidebar-surface p-3.5">
                                <Zap className="h-4 w-4 text-accent" aria-hidden="true" />
                                <div className="mt-2 text-xs font-semibold text-sidebar-text">Moteur pur</div>
                                <div className="mt-0.5 text-xs text-sidebar-muted">Formules &amp; limites</div>
                            </div>
                            <div className="rounded border border-sidebar-border border-t-2 border-t-primary bg-sidebar-surface p-3.5">
                                <ShieldAlert className="h-4 w-4 text-sidebar-text" aria-hidden="true" />
                                <div className="mt-2 text-xs font-semibold text-sidebar-text">Normes IEC</div>
                                <div className="mt-0.5 text-xs text-sidebar-muted">Profils versionnés</div>
                            </div>
                            <div className="rounded border border-sidebar-border border-t-2 border-t-accent bg-sidebar-surface p-3.5">
                                <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
                                <div className="mt-2 text-xs font-semibold text-sidebar-text">Multi-tenant</div>
                                <div className="mt-0.5 text-xs text-sidebar-muted">Isolation &amp; RBAC</div>
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-sidebar-border pt-4 font-mono text-xs text-sidebar-muted">
                        Engine v{app.engine_version} · {app.disclaimer}
                    </div>
                </div>

                {/* Right Login Panel */}
                <div className="heliotech-top-bar flex flex-1 flex-col justify-center bg-bg px-6 py-12 sm:px-12 lg:px-16">
                    <div className="mx-auto w-full max-w-md rounded border border-border bg-surface p-7">
                        <div className="mb-6 flex items-center gap-3 lg:hidden">
                            <div className="flex h-10 w-10 items-center justify-center rounded bg-accent text-white">
                                <Sun className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div>
                                <span className="font-heading text-lg font-bold text-text">SolarCalc</span>
                                <span className="block font-mono text-[11px] text-muted">Engine v{app.engine_version}</span>
                            </div>
                        </div>

                        <h1 className="font-heading text-2xl font-bold tracking-tight text-text">Connexion</h1>
                        <p className="mt-1 text-sm text-muted">
                            Accédez à l&apos;espace d&apos;ingénierie de votre organisation.
                        </p>

                        {(status || flash.success) && (
                            <AlertBanner tone="success" className="mt-4">
                                {status ?? flash.success}
                            </AlertBanner>
                        )}
                        {flash.error && (
                            <AlertBanner tone="danger" className="mt-4">
                                {flash.error}
                            </AlertBanner>
                        )}

                        <form onSubmit={submit} className="mt-6 space-y-4">
                            <InputField
                                label="Adresse e-mail professionnelle"
                                type="email"
                                autoComplete="username"
                                required
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                error={errors.email}
                                placeholder="ingenieur@bureau-etudes.com"
                            />

                            <InputField
                                label="Mot de passe"
                                type="password"
                                autoComplete="current-password"
                                required
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                error={errors.password}
                                placeholder="••••••••••••"
                            />

                            <div className="flex items-center justify-between text-xs">
                                <CheckboxField
                                    label="Rester connecté"
                                    checked={data.remember}
                                    onChange={(e) => setData('remember', e.target.checked)}
                                />
                                <Link href="/forgot-password" className="font-medium text-primary hover:underline">
                                    Mot de passe oublié ?
                                </Link>
                            </div>

                            <Button type="submit" loading={processing} size="lg" className="w-full">
                                {processing ? 'Connexion…' : 'Se connecter'}
                            </Button>
                        </form>

                        <p className="mt-6 text-center text-xs text-muted">
                            Nouveau bureau d&apos;études ?{' '}
                            <Link href="/register" className="font-semibold text-primary hover:underline">
                                Créer une organisation
                            </Link>
                        </p>

                        {app.demo_mode && (
                            <div className="mt-6 rounded border border-accent/35 bg-accent-soft p-4">
                                <div className="flex items-center gap-2 text-xs font-semibold text-text">
                                    <Mail className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                                    Comptes de démonstration (environnement local)
                                </div>
                                <p className="mt-1 text-xs text-muted">
                                    Cliquez sur un rôle pour pré-remplir les identifiants (mot de passe :{' '}
                                    <code className="font-mono font-semibold text-text">SolarCalc2026!</code>) :
                                </p>
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {[
                                        ['Super Admin', 'superadmin@solarcalc.local'],
                                        ['Admin', 'admin@solarcalc.local'],
                                        ['Ingénieur', 'ingenieur@solarcalc.local'],
                                        ['Technicien', 'technicien@solarcalc.local'],
                                        ['Lecteur', 'lecteur@solarcalc.local'],
                                    ].map(([label, email]) => (
                                        <button
                                            key={email}
                                            type="button"
                                            onClick={() => fillDemo(email)}
                                            className="cursor-pointer rounded border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-raised"
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
