import React from "react";
import { Link } from "@inertiajs/react";
import {
    Activity,
    Building2,
    Cable,
    ChevronRight,
    DraftingCompass,
    FileSpreadsheet,
    FileText,
    Sun,
    Zap,
} from "@/components/ui/icons";
import type { Building, Project } from "@/types";
import { routeUrl } from "@/lib/ziggy";

export type BuildingStepKey =
    "overview" | "energy" | "solar" | "electrical" | "diagrams" | "simulation";

export function ProjectContextBar({
    project,
    building,
    activeStep,
}: {
    project: Pick<Project, "id" | "reference" | "name">;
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
                className="sc-scroll-x flex gap-1 overflow-x-auto px-3"
                role="navigation"
                aria-label="Étapes de l'étude bâtiment"
            >
                {steps.map((step) => {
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
                            <span>{step.label}</span>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
}
