import React, { useState } from "react";
import { Head } from "@inertiajs/react";
import {
    Activity,
    BatteryCharging,
    Cable,
    FolderKanban,
    Package,
    Sun,
    Zap,
} from "@/components/ui/icons";
import { DimensionLine, StatusMark } from "@/components/domain/Planche";
import { EditorialHeader } from "@/components/domain/ClientProposal";
import AppLayout from "@/layouts/AppLayout";
import {
    AlertBanner,
    Badge,
    Button,
    Card,
    CheckboxField,
    ConfirmDialog,
    DemoBadge,
    EmptyState,
    InputField,
    KpiCard,
    Modal,
    SelectField,
    Skeleton,
    Tabs,
    TextareaField,
} from "@/components/ui/Primitives";
import { IssuePanel } from "@/components/domain/IssuePanel";
import { Preloader } from "@/components/ui/Preloader";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";

// Valeurs lues à l'exécution : la palette affichée suit le thème actif (Papier / Planche).
const COLOR_TOKENS = [
    { name: "--brand-bg", cls: "bg-bg" },
    { name: "--brand-surface", cls: "bg-surface" },
    { name: "--brand-surface-raised", cls: "bg-surface-raised" },
    { name: "--brand-sidebar", cls: "bg-sidebar" },
    { name: "--brand-border", cls: "bg-border" },
    { name: "--brand-text", cls: "bg-text" },
    { name: "--brand-text-muted", cls: "bg-muted" },
    { name: "--brand-primary", cls: "bg-primary" },
    { name: "--brand-accent", cls: "bg-accent" },
    { name: "--brand-success", cls: "bg-success" },
    { name: "--brand-warning", cls: "bg-warning" },
    { name: "--brand-danger", cls: "bg-danger" },
    { name: "--brand-info", cls: "bg-info" },
    { name: "--brand-energy-pv", cls: "bg-energy-pv" },
    { name: "--brand-energy-storage", cls: "bg-energy-storage" },
    { name: "--brand-energy-load", cls: "bg-energy-load" },
    { name: "--brand-energy-conversion", cls: "bg-energy-conversion" },
];

function TokenValue({ name }: { name: string }) {
    const [value, setValue] = React.useState("");
    React.useEffect(() => {
        const read = () =>
            setValue(
                getComputedStyle(document.documentElement)
                    .getPropertyValue(name)
                    .trim()
                    .toUpperCase(),
            );
        read();
        window.addEventListener("sc-theme-change", read);
        return () => window.removeEventListener("sc-theme-change", read);
    }, [name]);
    return <>{value || "—"}</>;
}

const SAMPLE_CIRCUITS = [
    {
        code: "Q1",
        name: "Éclairage bureau RDC",
        ib: 4.8,
        section: 1.5,
        vdrop: 1.42,
        cost: 185,
        status: "valid",
    },
    {
        code: "Q2",
        name: "Prises postes informatiques",
        ib: 11.4,
        section: 2.5,
        vdrop: 2.18,
        cost: 320,
        status: "valid",
    },
    {
        code: "Q3",
        name: "Climatisation salle serveurs",
        ib: 16.2,
        section: 4.0,
        vdrop: 2.85,
        cost: 540,
        status: "warning",
    },
    {
        code: "Q4",
        name: "Pompe forage triphasée",
        ib: 10.6,
        section: 4.0,
        vdrop: 1.95,
        cost: 690,
        status: "valid",
    },
    {
        code: "Q5",
        name: "Liaison champ PV String 1",
        ib: 13.8,
        section: 6.0,
        vdrop: 1.12,
        cost: 410,
        status: "valid",
    },
    {
        code: "Q6",
        name: "Liaison parc batteries 48 V",
        ib: 124.5,
        section: 50.0,
        vdrop: 0.74,
        cost: 890,
        status: "valid",
    },
    {
        code: "Q7",
        name: "Départ atelier soudure",
        ib: 28.9,
        section: 10.0,
        vdrop: 4.65,
        cost: 740,
        status: "warning",
    },
    {
        code: "Q8",
        name: "Prises laboratoire médical",
        ib: 13.1,
        section: 2.5,
        vdrop: 1.88,
        cost: 360,
        status: "valid",
    },
    {
        code: "Q9",
        name: "Liaison onduleur -> TGBT",
        ib: 36.4,
        section: 10.0,
        vdrop: 1.32,
        cost: 615,
        status: "valid",
    },
    {
        code: "Q10",
        name: "Éclairage extérieur périmètre",
        ib: 6.2,
        section: 2.5,
        vdrop: 3.45,
        cost: 430,
        status: "danger",
    },
];

export default function StyleGuideIndex() {
    const [activeTab, setActiveTab] = useState("components");
    const [modalOpen, setModalOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    return (
        <AppLayout
            title="Guide de style — Planche Vive"
            subtitle="Système de design SolarCalc (docs/DESIGN.md) · Composants réels, tokens et états d'interface"
            actions={
                <span className="rounded border border-border bg-bg px-2.5 py-1 font-mono text-xs text-primary">
                    DESIGN.md · v2.0
                </span>
            }
        >
            <Head title="Guide de style" />

            <div className="space-y-6">
                {/* 1. Typographie */}
                <Card accentTop className="p-5">
                    <h2 className="font-heading text-base font-bold text-text">
                        1. Typographie & échelle technique
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                        Polices 100 % locales (
                        <code className="font-mono">@fontsource</code>) : Chivo
                        (titres et texte), Chivo Mono (chiffres, unités,
                        étiquettes, codes IEC), Newsreader (registre client
                        éditorial).
                    </p>
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="space-y-2 border-l-3 border-l-primary pl-4">
                            <h1 className="font-heading text-3xl font-bold text-text">
                                H1 — Étude PV 15 kWc (30 px)
                            </h1>
                            <h2 className="font-heading text-2xl font-bold text-text">
                                H2 — Bilan énergétique (24 px)
                            </h2>
                            <h3 className="font-heading text-lg font-semibold text-text">
                                H3 — Compatibilité strings IEC 62548
                            </h3>
                            <h4 className="font-heading text-sm font-semibold text-text">
                                H4 — Paramètres de pose conducteur
                            </h4>
                            <p className="text-sm text-text">
                                Corps de texte standard (14 px Chivo) conçu pour
                                la lecture soutenue de notes de calcul et
                                diagnostics techniques.
                            </p>
                            <p className="text-xs text-muted">
                                Texte secondaire (12 px, contraste 6,1:1 sur
                                surface blanche) · Date :{" "}
                                {formatDate("2026-12-06")}.
                            </p>
                        </div>
                        <div className="space-y-2 rounded border border-border bg-bg p-4 font-mono text-xs tabular-nums">
                            <div className="text-muted">
                                Chiffres alignés (`tabular-nums`) & formats RDC
                                / FR
                            </div>
                            <div className="flex justify-between border-b border-border py-1">
                                <span>Puissance installée PV :</span>
                                <strong className="text-text">
                                    {formatNumber(14.85, 2)} kWc
                                </strong>
                            </div>
                            <div className="flex justify-between border-b border-border py-1">
                                <span>Total TTC (USD) :</span>
                                <strong className="text-text">
                                    {formatMoney(18450.5, "USD")}
                                </strong>
                            </div>
                            <div className="flex justify-between border-b border-border py-1">
                                <span>Total TTC (CDF) :</span>
                                <strong className="text-text">
                                    {formatMoney(52583925, "CDF")}
                                </strong>
                            </div>
                            <div className="flex justify-between py-1">
                                <span>Formule chute de tension :</span>
                                <strong className="text-primary">
                                    ΔU = 2 · Ib · L · (ρ/S · cos φ + X · sin φ)
                                </strong>
                            </div>
                        </div>
                    </div>
                </Card>

                {/* 1 bis. Signatures Planche Vive */}
                <Card className="p-5">
                    <h2 className="font-heading text-base font-bold text-text">
                        Signatures « Planche Vive »
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                        Marques d&apos;état (jamais la couleur seule), cotation
                        installé ≥ requis, en-tête éditorial du registre client.
                        Valeurs d&apos;exemple.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                        <StatusMark status="valid" />
                        <StatusMark status="valid_with_warnings" />
                        <StatusMark status="incomplete_missing_data" />
                        <StatusMark status="invalid" />
                    </div>
                    <div className="mt-4 grid gap-6 md:grid-cols-2">
                        <DimensionLine
                            label="Champ PV (exemple)"
                            installed={2.7}
                            required={2.44}
                            unit="kWc"
                            tone="pv"
                        />
                        <DimensionLine
                            label="Stockage utile (exemple)"
                            installed={6}
                            required={8.2}
                            unit="kWh"
                            tone="storage"
                        />
                    </div>
                    <div className="theme-paper mt-6 border border-border p-6">
                        <EditorialHeader
                            kicker="Proposition · exemple"
                            title={<i>Votre installation solaire</i>}
                            lede="Le registre Papier s'emploie pour tout ce que le client lit."
                        />
                    </div>
                </Card>

                {/* 2. Palette & Tokens */}
                <Card className="p-5">
                    <h2 className="font-heading text-base font-bold text-text">
                        2. Palette & tokens sémantiques (`--brand-*`)
                    </h2>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                        {COLOR_TOKENS.map((t) => (
                            <div
                                key={t.name}
                                className="rounded border border-border bg-surface p-2"
                            >
                                <div
                                    className={`h-12 w-full rounded border border-border ${t.cls}`}
                                />
                                <div className="mt-2 font-mono text-[11px] font-semibold text-text">
                                    <TokenValue name={t.name} />
                                </div>
                                <div className="truncate font-mono text-[11px] text-muted">
                                    {t.name}
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>

                {/* 3. Boutons & Badges */}
                <Card className="p-5">
                    <h2 className="font-heading text-base font-bold text-text">
                        3. Boutons, états & badges
                    </h2>
                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <Button variant="primary">Action primaire</Button>
                        <Button variant="secondary">Action secondaire</Button>
                        <Button variant="accent">Action solaire</Button>
                        <Button variant="danger">Action destructive</Button>
                        <Button variant="ghost">Action tertiaire</Button>
                        <Button variant="primary" loading>
                            Calcul en cours
                        </Button>
                        <Button variant="secondary" disabled>
                            Désactivé
                        </Button>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                        <Badge tone="neutral">Neutre</Badge>
                        <Badge tone="primary">Primaire</Badge>
                        <Badge tone="accent">Photovoltaïque</Badge>
                        <Badge tone="success">Conforme</Badge>
                        <Badge tone="warning">Alerte</Badge>
                        <Badge tone="danger">Critique</Badge>
                        <Badge tone="info">Information</Badge>
                        <DemoBadge />
                    </div>
                </Card>

                {/* 4. Formulaires */}
                <Card className="p-5">
                    <h2 className="font-heading text-base font-bold text-text">
                        4. Formulaires accessibles
                    </h2>
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                        <InputField
                            label="Tension nominale DC"
                            type="number"
                            defaultValue="48"
                            unit="V"
                            required
                            hint="Tension bus batteries (12 / 24 / 48 V)"
                        />
                        <InputField
                            label="Courant de court-circuit Isc"
                            type="number"
                            defaultValue="-5"
                            unit="A"
                            required
                            error="Le courant Isc doit être strictement positif."
                        />
                        <SelectField
                            label="Mode de pose (IEC 60364-5-52)"
                            defaultValue="C"
                        >
                            <option value="B1">B1 — Conduit encastré</option>
                            <option value="C">
                                C — Câble apparent sur paroi
                            </option>
                            <option value="E">
                                E — Chemin de câbles perforé
                            </option>
                        </SelectField>
                        <TextareaField
                            label="Hypothèses & observations de site"
                            rows={2}
                            className="md:col-span-2"
                            placeholder="Masque bâtiment voisin au sud-ouest après 16h30…"
                        />
                        <div className="flex flex-col justify-center gap-3">
                            <CheckboxField
                                label="Inclure les formules dans le rapport PDF"
                                hint="Ajoute l'annexe méthodologique IEC."
                                defaultChecked
                            />
                            <InputField
                                label="Fiche technique PDF"
                                type="file"
                                accept=".pdf"
                            />
                        </div>
                    </div>
                </Card>

                {/* 5. KPI & Tableau technique */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <KpiCard
                        label="Champ PV installé"
                        value="14,85"
                        unit="kWc"
                        sublabel="27 panneaux × 550 Wc"
                        tone="accent"
                        icon={Sun}
                    />
                    <KpiCard
                        label="Parc batteries"
                        value="40,96"
                        unit="kWh"
                        sublabel="8 modules 51,2 V / 100 Ah"
                        tone="primary"
                        icon={BatteryCharging}
                    />
                    <KpiCard
                        label="Autonomie simulée"
                        value="98,4"
                        unit="%"
                        sublabel="Simulation 8 760 h"
                        tone="success"
                        icon={Activity}
                    />
                    <KpiCard
                        label="Circuits conformes"
                        value="9 / 10"
                        sublabel="1 dépassement chute ΔU"
                        tone="warning"
                        icon={Cable}
                    />
                </div>

                <Card className="overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border bg-tech-grid px-5 py-3">
                        <h2 className="font-heading text-sm font-bold text-text">
                            5. Tableau de données techniques (10 lignes)
                        </h2>
                        <span className="font-mono text-xs text-muted">
                            IEC 60364-5-52
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-border text-sm">
                            <thead className="bg-surface-raised text-left text-xs font-semibold text-muted">
                                <tr>
                                    <th className="px-4 py-2.5">Repère</th>
                                    <th className="px-4 py-2.5">Circuit</th>
                                    <th className="px-4 py-2.5 text-right">
                                        Courant Ib
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Section
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Chute ΔU
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Coût estimé
                                    </th>
                                    <th className="px-4 py-2.5">Statut</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border bg-surface">
                                {SAMPLE_CIRCUITS.map((c) => (
                                    <tr key={c.code} className="hover:bg-bg/60">
                                        <td className="px-4 py-2 font-mono text-xs font-semibold text-primary">
                                            {c.code}
                                        </td>
                                        <td className="px-4 py-2 text-text">
                                            {c.name}
                                        </td>
                                        <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                                            {formatNumber(c.ib, 1)} A
                                        </td>
                                        <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                                            {formatNumber(c.section, 1)} mm²
                                        </td>
                                        <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                                            {formatNumber(c.vdrop, 2)} %
                                        </td>
                                        <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                                            {formatMoney(c.cost, "USD")}
                                        </td>
                                        <td className="px-4 py-2">
                                            <Badge
                                                tone={
                                                    c.status === "valid"
                                                        ? "success"
                                                        : c.status === "warning"
                                                          ? "warning"
                                                          : "danger"
                                                }
                                            >
                                                {c.status === "valid"
                                                    ? "Conforme"
                                                    : c.status === "warning"
                                                      ? "Limite proche"
                                                      : "Non conforme"}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>

                {/* 6. Feedback, Diagnostics, États & Interactions */}
                <Card className="p-5">
                    <h2 className="font-heading text-base font-bold text-text">
                        6. Feedback, onglets, modales & états
                    </h2>
                    <div className="mt-3">
                        <Tabs
                            activeKey={activeTab}
                            onChange={setActiveTab}
                            tabs={[
                                {
                                    key: "components",
                                    label: "Alertes & Modales",
                                    icon: Zap,
                                },
                                {
                                    key: "empty",
                                    label: "État vide & Skeleton",
                                    icon: Package,
                                },
                                {
                                    key: "issues",
                                    label: "Panneau Diagnostics",
                                    icon: FolderKanban,
                                },
                            ]}
                        />
                    </div>

                    {activeTab === "components" && (
                        <div className="mt-4 space-y-3">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <AlertBanner
                                    tone="success"
                                    title="Dimensionnement cohérent"
                                >
                                    Voc à froid (462 V) inférieur à la limite
                                    onduleur (550 V).
                                </AlertBanner>
                                <AlertBanner
                                    tone="warning"
                                    title="Hypothèse climatique par défaut"
                                >
                                    Température minimale non saisie : 10 °C
                                    appliqué depuis le profil normatif.
                                </AlertBanner>
                                <AlertBanner
                                    tone="danger"
                                    title="Surtension DC critique"
                                >
                                    Réduisez le nombre de panneaux en série (max
                                    10 panneaux/string).
                                </AlertBanner>
                                <AlertBanner
                                    tone="info"
                                    title="Référentiel actif"
                                >
                                    Calcul basé sur IEC 60364-5-52 / IEC 62548-1
                                    (édition 2024).
                                </AlertBanner>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-2">
                                <Button
                                    variant="primary"
                                    onClick={() => setModalOpen(true)}
                                >
                                    Ouvrir une modale
                                </Button>
                                <Button
                                    variant="danger"
                                    onClick={() => setConfirmOpen(true)}
                                >
                                    Ouvrir une confirmation
                                </Button>
                            </div>
                        </div>
                    )}

                    {activeTab === "empty" && (
                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                            <EmptyState
                                icon={FolderKanban}
                                title="Aucun projet archivé"
                                description="Les études archivées apparaîtront ici et pourront être restaurées à tout moment."
                                action={
                                    <Button size="sm">Créer un projet</Button>
                                }
                            />
                            <Card className="space-y-3 p-5">
                                <div className="text-xs font-semibold text-muted">
                                    État de chargement (Skeleton)
                                </div>
                                <Skeleton className="h-5 w-1/3" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-5/6" />
                                <Skeleton className="h-10 w-full" />
                            </Card>
                        </div>
                    )}

                    {activeTab === "issues" && (
                        <div className="mt-4">
                            <IssuePanel
                                run={{
                                    id: 1,
                                    module_type: "pv_sizing",
                                    version_number: 3,
                                    is_current: true,
                                    engine_version: "2.0.0",
                                    status: "valid_with_warnings",
                                    inputs_json: {},
                                    units_json: {},
                                    assumptions_json: [
                                        {
                                            code: "PR_COMPOSITE",
                                            message:
                                                "PR composite calculé à 0,765 selon les pertes déclarées.",
                                            severity: "assumption",
                                        },
                                    ],
                                    missing_data_json: [],
                                    warnings_json: [
                                        {
                                            code: "HIGH_SHADING",
                                            message:
                                                "Pertes ombrage à 15 % : étude masque 3D recommandée.",
                                            severity: "warning",
                                        },
                                    ],
                                    errors_json: [],
                                    outputs_json: {},
                                    summary_metrics_json: {},
                                    created_at: "2026-12-06T10:30:00Z",
                                    formulas_json: [
                                        {
                                            code: "PV_REQUIRED_WP",
                                            name: "Puissance crête requise",
                                            expression:
                                                "P_pv = (E_jour × c_couverture) / (HSP × PR)",
                                            variables:
                                                "E_jour [Wh/j], HSP [h/j], PR [-]",
                                            validity_conditions:
                                                "HSP > 0, 0.2 < PR <= 0.95",
                                            limits: "Moyenne annuelle ; compléter par simulation horaire 8 760 h.",
                                            standard_ref: "IEC 62548-1",
                                        },
                                    ],
                                }}
                            />
                        </div>
                    )}
                </Card>

                {/* Preloader */}
                <Card className="p-5">
                    <h2 className="font-heading text-base font-semibold text-text">
                        Préchargeur « Planche Vive »
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                        Affiché dès le chargement initial HTML (zéro flash
                        blanc) et automatiquement lors des navigations Inertia
                        &gt; 180 ms.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                        <Preloader
                            variant="inline"
                            label="Chargement du moteur de calcul…"
                            sublabel="SOLARCALC · PV & IEC"
                        />
                    </div>
                </Card>
            </div>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title="Exemple de modale accessible"
                subtitle="Fermeture par touche Échap ou clic extérieur"
            >
                <p className="text-sm text-text">
                    Toutes les modales SolarCalc implémentent{" "}
                    <code className="font-mono">role=&quot;dialog&quot;</code>,{" "}
                    <code className="font-mono">
                        aria-modal=&quot;true&quot;
                    </code>{" "}
                    et le filet cuivre supérieur.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <Button
                        variant="secondary"
                        onClick={() => setModalOpen(false)}
                    >
                        Fermer
                    </Button>
                    <Button
                        variant="primary"
                        onClick={() => setModalOpen(false)}
                    >
                        Valider
                    </Button>
                </div>
            </Modal>

            <ConfirmDialog
                open={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                onConfirm={() => setConfirmOpen(false)}
                title="Confirmer l'archivage"
                message="Cette fenêtre remplace les appels natifs window.confirm() dans toute l'application."
                confirmLabel="Archiver"
            />
        </AppLayout>
    );
}
