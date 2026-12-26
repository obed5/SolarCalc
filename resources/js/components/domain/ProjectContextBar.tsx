import React from "react";
import { Link } from "@inertiajs/react";
import {
    Activity,
    Building2,
    Cable,
    Camera,
    Plug,
    ChevronRight,
    DraftingCompass,
    FileSpreadsheet,
    FileText,
    Sun,
    Zap,
} from "@/components/ui/icons";
import type { Building, Project, ProjectActivity } from "@/types";
import { routeUrl } from "@/lib/ziggy";

export type BuildingStepKey =
    "overview" | "rooms" | "low_voltage" | "energy" | "solar" | "electrical" | "diagrams" | "simulation";

/** Étapes utiles à chaque métier ; un projet mixte les montre toutes. */
const STEPS_BY_ACTIVITY: Partial<Record<ProjectActivity, BuildingStepKey[]>> = {
    energy: ["overview", "rooms", "energy", "solar", "electrical", "diagrams", "simulation"],
    low_voltage: ["overview", "rooms", "low_voltage", "energy", "diagrams"],
};

export function ProjectContextBar({
    project,
    building,
    activeStep,
}: {
    project: Pick<Project, "id" | "reference" | "name" | "activity">;
    building: Pick<Building, "id" | "code" | "name">;
    activeStep: BuildingStepKey;
}) {
    const steps: Array<{
        key: BuildingStepKey;
        label: string;
        href: string;
        icon: React.ComponentType<{ className?: string }>;
    }> = [
        {
            key: "overview",
            label: "Synthèse",
            href: routeUrl("projects.buildings.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Building2,
        },
        {
            key: "rooms",
            label: "Pièces",
            href: routeUrl("projects.buildings.rooms.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Plug,
        },
        {
            key: "low_voltage",
            label: "Courants faibles",
            href: routeUrl("projects.buildings.low-voltage.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Camera,
        },
        {
            key: "energy",
            label: "1. Énergie",
            href: routeUrl("projects.buildings.energy.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Zap,
        },
        {
            key: "solar",
            label: "2. Solaire & MPPT",
            href: routeUrl("projects.buildings.solar.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Sun,
        },
        {
            key: "electrical",
            label: "3. Calculs IEC",
            href: routeUrl("projects.buildings.electrical.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Cable,
        },
        {
            key: "diagrams",
            label: "4. Schémas CAO",
            href: routeUrl("projects.buildings.diagrams.index", {
                project: project.id,
                building: building.id,
            }),
            icon: DraftingCompass,
        },
        {
            key: "simulation",
            label: "5. Simulation",
            href: routeUrl("projects.buildings.simulation.show", {
                project: project.id,
                building: building.id,
            }),
            icon: Activity,
        },
    ];
    const allowed = STEPS_BY_ACTIVITY[project.activity];
    // L'étape ouverte reste affichée, même hors du métier du projet.
    const visible = allowed
        ? steps.filter((s) => allowed.includes(s.key) || s.key === activeStep)
        : steps;

    return (
        <div className="mb-5 border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-tech-grid px-4 py-2 font-mono text-[11px] tracking-wide uppercase">
                <nav
                    aria-label="Fil d'Ariane"
                    className="flex flex-wrap items-center gap-1.5 text-muted"
                >
                    <Link
                        href={routeUrl("projects.index")}
                        className="hover:text-primary hover:underline"
                    >
                        Projets
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <Link
                        href={routeUrl("projects.show", {
                            project: project.id,
                        })}
                        className="font-mono font-medium text-text hover:text-primary hover:underline"
                    >
                        {project.reference}
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="font-medium text-primary">
                        {building.code} — {building.name}
                    </span>
                </nav>
                <div className="flex items-center gap-2">
                    <Link
                        href={routeUrl("quotations.index")}
                        className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-2 py-1 font-medium text-text hover:bg-surface-raised"
                    >
                        <FileSpreadsheet
                            className="h-3.5 w-3.5 text-primary"
                            aria-hidden="true"
                        />
                        Devis
                    </Link>
                    <Link
                        href={routeUrl("reports.index")}
                        className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-2 py-1 font-medium text-text hover:bg-surface-raised"
                    >
                        <FileText
                            className="h-3.5 w-3.5 text-accent"
                            aria-hidden="true"
                        />
                        Rapports
                    </Link>
                </div>
            </div>

            <div
                className="sc-scroll-x flex gap-1 overflow-x-auto overflow-y-hidden px-3"
                role="navigation"
                aria-label="Étapes de l'étude bâtiment"
            >
                {visible.map((step) => {
                    const Icon = step.icon;
                    const active = step.key === activeStep;
                    return (
                        <Link
                            key={step.key}
                            href={step.href}
                            aria-current={active ? "page" : undefined}
                            className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs transition ${
                                active
                                    ? "border-primary font-bold text-text"
                                    : "border-transparent font-medium text-muted hover:text-text"
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{project.activity === "low_voltage" ? step.label.replace(/^\d\. /, "") : step.label}</span>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
}
