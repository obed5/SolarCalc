import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Lock, Mail, ShieldAlert, Sun, Zap } from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { Button, InputField } from '@/components/ui/Primitives';

export default function Login() {
    const { app } = usePage<SharedPageProps>().props;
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
            <div className="flex min-h-screen bg-slate-950">
                {/* Left Engineering Hero */}
                <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-12 text-white lg:flex">
                    <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />

                    <div className="relative flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-lg">
                            <Sun className="h-6 w-6" />
                        </div>
                        <div>
                            <div className="text-xl font-bold tracking-tight">SolarCalc</div>
                            <div className="font-mono text-xs text-slate-400">
                                Ingénierie Photovoltaïque & Conception Électrique
                            </div>
                        </div>
                    </div>

                    <div className="relative max-w-lg space-y-6">
                        <h2 className="text-3xl font-bold leading-tight tracking-tight">
                            Dimensionnement solaire rigoureux, calculs IEC traçables et conception de schémas.
                        </h2>
                        <p className="text-sm leading-relaxed text-slate-300">
                            Plateforme modulaire conçue pour les bureaux d&apos;études : bilans énergétiques,
                            compatibilité strings/onduleurs/BMS, calculs de câbles et protections, simulation horaire,
                            schémas électriques et devis multi-devises USD/CDF.
                        </p>
                        <div className="grid grid-cols-3 gap-4 pt-2">
                            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                                <Zap className="h-4 w-4 text-amber-400" />
                                <div className="mt-2 text-xs font-semibold">Moteur pur</div>
                                <div className="mt-0.5 text-[11px] text-slate-400">Versionné & auditable</div>
                            </div>
                            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                                <ShieldAlert className="h-4 w-4 text-emerald-400" />
                                <div className="mt-2 text-xs font-semibold">Normes IEC</div>
                                <div className="mt-0.5 text-[11px] text-slate-400">Profils par pays</div>
                            </div>
                            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                                <Lock className="h-4 w-4 text-sky-400" />
                                <div className="mt-2 text-xs font-semibold">Multi-tenant</div>
                                <div className="mt-0.5 text-[11px] text-slate-400">5 rôles RBAC</div>
                            </div>
                        </div>
                    </div>

                    <div className="relative text-xs text-slate-500">
                        Engine v{app.engine_version} · {app.disclaimer}
                    </div>
                </div>

                {/* Right Login Panel */}
                <div className="flex flex-1 flex-col justify-center bg-slate-50 px-6 py-12 sm:px-12 lg:px-16">
                    <div className="mx-auto w-full max-w-md">
                        <div className="mb-8 flex items-center gap-3 lg:hidden">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
                                <Sun className="h-5 w-5" />
                            </div>
                            <span className="text-lg font-bold text-slate-900">SolarCalc</span>
                        </div>

                        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Connexion</h1>
                        <p className="mt-1.5 text-sm text-slate-600">
                            Accédez à l&apos;espace d&apos;ingénierie de votre organisation.
                        </p>

                        <form onSubmit={submit} className="mt-7 space-y-4">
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
                                <label className="flex items-center gap-2 text-slate-600">
                                    <input
                                        type="checkbox"
                                        checked={data.remember}
                                        onChange={(e) => setData('remember', e.target.checked)}
                                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                                    />
                                    Rester connecté
                                </label>
                                <Link href="/forgot-password" className="font-medium text-amber-700 hover:underline">
                                    Mot de passe oublié ?
                                </Link>
                            </div>

                            <Button type="submit" disabled={processing} size="lg" className="w-full">
                                {processing ? 'Connexion...' : 'Se connecter'}
                            </Button>
                        </form>

                        <p className="mt-6 text-center text-xs text-slate-600">
                            Nouveau bureau d&apos;études ?{' '}
                            <Link href="/register" className="font-semibold text-amber-700 hover:underline">
                                Créer une organisation
                            </Link>
                        </p>

                        {app.demo_mode && (
                            <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50/80 p-4">
                                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                                    <Mail className="h-3.5 w-3.5" />
                                    Comptes de démonstration (environnement local)
                                </div>
                                <p className="mt-1 text-[11px] text-amber-800">
                                    Cliquez sur un rôle pour pré-remplir les identifiants de test (mot de passe :{' '}
                                    <code className="font-mono font-semibold">SolarCalc2026!</code>) :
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
                                            className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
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
