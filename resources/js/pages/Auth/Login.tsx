import React from "react";
import { Head, Link, useForm, usePage } from "@inertiajs/react";
import { Mail } from "@/components/ui/icons";
import { BrandMark } from "@/components/ui/BrandMark";
import type { SharedPageProps } from "@/types";
import {
    AlertBanner,
    Button,
    CheckboxField,
    InputField,
} from "@/components/ui/Primitives";

export default function Login({ status, canRegister = false }: { status?: string; canRegister?: boolean }) {
    const { app, flash } = usePage<SharedPageProps>().props;
    const { data, setData, post, processing, errors } = useForm({
        email: "",
        password: "",
        remember: false,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post("/login");
    };

    const fillDemo = (email: string) => {
        setData({ email, password: "SolarCalc2026!", remember: true });
    };

    return (
        <>
            <Head title="Connexion" />
            <div className="flex min-h-screen bg-bg text-text">
                {/* Planche d'accueil : schéma de principe décoratif (aucune donnée chiffrée) */}
                <div className="bg-tech-grid-dark relative hidden w-1/2 flex-col justify-between border-r border-sidebar-border p-12 text-sidebar-text lg:flex">
                    <div className="flex items-center gap-2.5">
                        <svg
                            width="28"
                            height="28"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFB020"
                            strokeWidth="2"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="12" r="4" />
                            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                        </svg>
                        <div>
                            <div className="font-heading text-xl leading-none font-extrabold tracking-tight">
                                {app.name}
                            </div>
                            <div className="mt-1 font-mono text-[11px] tracking-wider text-sidebar-muted uppercase">
                                Planche 00 · Ingénierie PV &amp; électrique
                            </div>
                        </div>
                    </div>

                    <div className="max-w-xl">
                        <svg
                            viewBox="0 0 520 190"
                            className="h-auto w-full"
                            aria-hidden="true"
                            fontFamily="var(--font-mono)"
                            fontSize="10"
                        >
                            <g stroke="#EAF2FF" strokeWidth="1.3" fill="none">
                                {[0, 1, 2, 3].map((i) => (
                                    <g key={i}>
                                        <rect
                                            x={10 + i * 34}
                                            y={20}
                                            width={28}
                                            height={42}
                                        />
                                        <path d={`M${10 + i * 34} 34 l28 -8`} />
                                    </g>
                                ))}
                                <rect x="210" y="60" width="110" height="50" />
                                <rect x="225" y="140" width="80" height="36" />
                                <path d="M233 150v16M247 154v8M261 150v16M275 154v8" />
                                <rect x="400" y="60" width="110" height="50" />
                            </g>
                            <path
                                d="M150 41 H180 V85 H210"
                                stroke="#FFB020"
                                strokeWidth="2.5"
                                fill="none"
                                className="sc-flow"
                            />
                            <path
                                d="M265 110 V140"
                                stroke="#A8E05F"
                                strokeWidth="2.5"
                                fill="none"
                                className="sc-flow"
                            />
                            <path
                                d="M320 85 H400"
                                stroke="#EAF2FF"
                                strokeWidth="2.5"
                                fill="none"
                                className="sc-flow"
                            />
                            <g fill="#9EC1EE">
                                <text x="10" y="78">
                                    CHAMP PV
                                </text>
                                <text x="222" y="90">
                                    ONDULEUR
                                </text>
                                <text x="315" y="162">
                                    BATTERIES
                                </text>
                                <text x="412" y="90">
                                    CHARGES
                                </text>
                            </g>
                        </svg>
                        <h2 className="mt-10 font-heading text-4xl leading-[1.05] font-extrabold tracking-tight">
                            Dimensionner, vérifier, chiffrer&nbsp;: chaque
                            chiffre a sa formule.
                        </h2>
                        <p className="mt-4 max-w-lg text-sm leading-relaxed text-sidebar-muted">
                            Bilans énergétiques, champ PV, batteries,
                            régulateurs MPPT/PWM, compatibilité onduleurs/BMS,
                            calculs IEC, schémas vectoriels, devis USD/CDF et
                            factures.
                        </p>
                        <dl className="mt-8 grid grid-cols-3 border-t border-sidebar-border">
                            {[
                                ["Moteur", "Formules & limites"],
                                ["Normes", "Profils IEC versionnés"],
                                ["Accès", "Isolation & RBAC"],
                            ].map(([k, v]) => (
                                <div
                                    key={k}
                                    className="border-r border-sidebar-border py-3 pr-3 last:border-r-0 [&:not(:first-child)]:pl-3"
                                >
                                    <dt className="font-mono text-[11px] tracking-wider text-[#FFB020] uppercase">
                                        {k}
                                    </dt>
                                    <dd className="mt-1 text-xs text-sidebar-text">
                                        {v}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>

                    <div className="border-t border-sidebar-border pt-4 font-mono text-[11px] text-sidebar-muted">
                        Moteur v{app.engine_version} · {app.disclaimer}
                    </div>
                </div>

                {/* Right Login Panel */}
                <div className="bg-tech-grid flex flex-1 flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
                    <div className="heliotech-top-bar mx-auto w-full max-w-md border border-border bg-surface p-7">
                        <div className="mb-6 flex items-center gap-3 lg:hidden">
                            <BrandMark size={30} />
                            <div>
                                <span className="font-heading text-lg font-bold text-text">
                                    {app.name}
                                </span>
                                <span className="block font-mono text-[11px] text-muted">
                                    Engine v{app.engine_version}
                                </span>
                            </div>
                        </div>

                        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-text">
                            Connexion
                        </h1>
                        <p className="mt-1 text-sm text-muted">
                            Accédez à l&apos;espace d&apos;ingénierie de votre
                            organisation.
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
                                onChange={(e) =>
                                    setData("email", e.target.value)
                                }
                                error={errors.email}
                                placeholder="ingenieur@bureau-etudes.com"
                            />

                            <InputField
                                label="Mot de passe"
                                type="password"
                                autoComplete="current-password"
                                required
                                value={data.password}
                                onChange={(e) =>
                                    setData("password", e.target.value)
                                }
                                error={errors.password}
                                placeholder="••••••••••••"
                            />

                            <div className="flex items-center justify-between text-xs">
                                <CheckboxField
                                    label="Rester connecté"
                                    checked={data.remember}
                                    onChange={(e) =>
                                        setData("remember", e.target.checked)
                                    }
                                />
                                <Link
                                    href="/forgot-password"
                                    className="font-medium text-primary hover:underline"
                                >
                                    Mot de passe oublié ?
                                </Link>
                            </div>

                            <Button
                                type="submit"
                                loading={processing}
                                size="lg"
                                className="w-full"
                            >
                                {processing ? "Connexion…" : "Se connecter"}
                            </Button>
                        </form>

                        {canRegister && <p className="mt-6 text-center text-xs text-muted">
                            Nouveau bureau d&apos;études ?{" "}
                            <Link
                                href="/register"
                                className="font-semibold text-primary hover:underline"
                            >
                                Créer une organisation
                            </Link>
                        </p>}

                        {app.demo_mode && (
                            <div className="mt-6 border border-border bg-surface-raised p-4">
                                <div className="flex items-center gap-2 text-xs font-semibold text-text">
                                    <Mail
                                        className="h-3.5 w-3.5 text-annotation"
                                        aria-hidden="true"
                                    />
                                    Comptes de démonstration (environnement
                                    local)
                                </div>
                                <p className="mt-1 text-xs text-muted">
                                    Cliquez sur un rôle pour pré-remplir les
                                    identifiants (mot de passe :{" "}
                                    <code className="font-mono font-semibold text-text">
                                        SolarCalc2026!
                                    </code>
                                    ) :
                                </p>
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {[
                                        [
                                            "Super Admin",
                                            "superadmin@solarcalc.local",
                                        ],
                                        ["Admin", "admin@solarcalc.local"],
                                        [
                                            "Ingénieur",
                                            "ingenieur@solarcalc.local",
                                        ],
                                        [
                                            "Technicien",
                                            "technicien@solarcalc.local",
                                        ],
                                        ["Lecteur", "lecteur@solarcalc.local"],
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
