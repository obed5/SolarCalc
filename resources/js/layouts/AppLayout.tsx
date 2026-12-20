import React, { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    Calculator,
    CheckCircle2,
    Cpu,
    FileSpreadsheet,
    FileText,
    FolderKanban,
    LayoutDashboard,
    LogOut,
    Menu,
    Package,
    Receipt,
    Zap,
    Palette,
    Settings,
    ShieldCheck,
    Sun,
    Users,
    X,
} from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { DemoBadge } from '@/components/ui/Primitives';

interface NavItem {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    activeMatch: string;
}

interface NavGroup {
    heading: string;
    items: NavItem[];
}

export default function AppLayout({
    title,
    subtitle,
    actions,
    children,
}: {
    title: string;
    subtitle?: string;
    actions?: React.ReactNode;
    children: React.ReactNode;
}) {
    const page = usePage<SharedPageProps>();
    const { auth, flash, app } = page.props;
    const [mobileOpen, setMobileOpen] = useState(false);
    const currentPath = page.url.split('?')[0] ?? '';

    const perms = auth.user?.permissions;
    const canAccessAdmin =
        hasPermission(perms, 'users.manage') ||
        hasPermission(perms, 'norms.manage') ||
        hasPermission(perms, 'settings.manage') ||
        hasPermission(perms, 'backups.manage') ||
        hasPermission(perms, 'activity_logs.view');

    const navGroups: NavGroup[] = [
        {
            heading: 'Études & Projets',
            items: [
                { label: 'Tableau de bord', href: routeUrl('dashboard'), icon: LayoutDashboard, activeMatch: '/dashboard' },
                { label: 'Clients', href: routeUrl('clients.index'), icon: Users, activeMatch: '/clients' },
                { label: 'Projets & Bâtiments', href: routeUrl('projects.index'), icon: FolderKanban, activeMatch: '/projects' },
            ],
        },
        {
            heading: 'Ingénierie & Outils',
            items: [
                ...(hasPermission(perms, 'studies.run') && hasPermission(perms, 'quotations.manage')
                    ? [{ label: 'Dimensionnement rapide', href: routeUrl('quick-sizing.create'), icon: Zap, activeMatch: '/quick-sizing' }]
                    : []),
                { label: 'Calculateurs rapides', href: '/calculators', icon: Calculator, activeMatch: '/calculators' },
                { label: 'Catalogue matériel', href: routeUrl('catalog.index'), icon: Package, activeMatch: '/catalog' },
                { label: 'Devis USD / CDF', href: routeUrl('quotations.index'), icon: FileSpreadsheet, activeMatch: '/quotations' },
                ...(hasPermission(perms, 'quotations.view')
                    ? [{ label: 'Factures & paiements', href: routeUrl('invoices.index'), icon: Receipt, activeMatch: '/invoices' }]
                    : []),
                { label: 'Rapports & Exports', href: routeUrl('reports.index'), icon: FileText, activeMatch: '/reports' },
            ],
        },
        {
            heading: 'Système',
            items: [
                ...(canAccessAdmin
                    ? [{ label: 'Administration', href: routeUrl('admin.index'), icon: Settings, activeMatch: '/admin' }]
                    : []),
                { label: 'Guide de style', href: '/style-guide', icon: Palette, activeMatch: '/style-guide' },
            ],
        },
    ];

    const roleLabelMap: Record<string, string> = {
        super_admin: 'Super Admin',
        admin: 'Administrateur',
        engineer: 'Ingénieur',
        technician: 'Technicien',
        viewer: 'Lecteur',
    };

    const primaryRole = auth.user?.roles[0] ? roleLabelMap[auth.user.roles[0]] ?? auth.user.roles[0] : 'Utilisateur';

    const handleLogout = () => {
        router.post('/logout');
    };

    const renderNav = () => (
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Navigation principale">
            {navGroups.map((group) => (
                <div key={group.heading}>
                    <div className="px-3 pb-1.5 font-mono text-[11px] font-medium tracking-wider text-sidebar-muted uppercase">
                        {group.heading}
                    </div>
                    <div className="space-y-0.5">
                        {group.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = currentPath === item.activeMatch || currentPath.startsWith(`${item.activeMatch}/`);

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    aria-current={isActive ? 'page' : undefined}
                                    className={`flex min-h-[38px] items-center gap-3 rounded px-3 py-2 text-sm font-medium transition ${
                                        isActive
                                            ? 'border-l-3 border-l-accent bg-sidebar-surface text-sidebar-text'
                                            : 'text-sidebar-muted hover:bg-sidebar-surface/70 hover:text-sidebar-text'
                                    }`}
                                >
                                    <Icon
                                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-accent' : 'text-sidebar-muted'}`}
                                        aria-hidden="true"
                                    />
                                    <span className="truncate">{item.label}</span>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            ))}
        </nav>
    );

    const renderSidebarFooter = () => (
        <div className="border-t border-sidebar-border p-4">
            <div className="rounded border border-sidebar-border bg-sidebar-surface p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-sidebar-text">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span className="truncate">{auth.user?.organization?.name ?? 'Espace global'}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-xs text-sidebar-muted">
                    <span>{primaryRole}</span>
                    <span className="font-mono text-sidebar-text">
                        {auth.user?.organization?.default_currency ?? 'USD'}
                    </span>
                </div>
            </div>
            <button
                type="button"
                onClick={handleLogout}
                className="mt-3 flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded border border-sidebar-border px-3 py-2 text-xs font-medium text-sidebar-text transition hover:bg-sidebar-surface"
            >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Déconnexion
            </button>
        </div>
    );

    return (
        <div className="flex min-h-screen bg-bg text-text">
            {/* Desktop Sidebar */}
            <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-text lg:flex">
                <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-5">
                    <div className="flex h-9 w-9 items-center justify-center rounded bg-accent text-white">
                        <Sun className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <div className="font-heading text-base font-bold tracking-tight text-sidebar-text">SolarCalc</div>
                        <div className="font-mono text-[11px] text-sidebar-muted">
                            Engine v{app.engine_version} · IEC
                        </div>
                    </div>
                </div>

                {renderNav()}
                {renderSidebarFooter()}
            </aside>

            {/* Mobile Drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu principal">
                    <div className="fixed inset-0 bg-sidebar/75" onClick={() => setMobileOpen(false)} />
                    <div className="relative flex w-72 max-w-[85vw] flex-col bg-sidebar text-sidebar-text shadow-overlay">
                        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
                            <span className="flex items-center gap-2 font-heading text-sm font-bold">
                                <Sun className="h-5 w-5 text-accent" aria-hidden="true" /> SolarCalc
                            </span>
                            <button
                                type="button"
                                onClick={() => setMobileOpen(false)}
                                aria-label="Fermer le menu"
                                className="rounded p-2 text-sidebar-muted hover:bg-sidebar-surface hover:text-sidebar-text"
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>
                        {renderNav()}
                        {renderSidebarFooter()}
                    </div>
                </div>
            )}

            {/* Main Content */}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="heliotech-top-bar sticky top-0 z-30 border-b border-border bg-surface">
                    <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
                        <div className="flex min-w-0 items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setMobileOpen(true)}
                                aria-label="Ouvrir le menu de navigation"
                                className="rounded border border-border p-2 text-text hover:bg-surface-raised lg:hidden"
                            >
                                <Menu className="h-5 w-5" aria-hidden="true" />
                            </button>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="truncate font-heading text-lg font-bold tracking-tight text-text">
                                        {title}
                                    </h1>
                                    {auth.user?.organization?.is_demo && <DemoBadge />}
                                </div>
                                {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            {actions}
                            <div className="hidden items-center gap-2 border-l border-border pl-3 sm:flex">
                                <div className="text-right">
                                    <div className="text-xs font-semibold text-text">{auth.user?.name}</div>
                                    <div className="font-mono text-[11px] text-muted">{primaryRole}</div>
                                </div>
                                <div
                                    aria-hidden="true"
                                    className="flex h-8 w-8 items-center justify-center rounded bg-primary font-mono text-xs font-semibold text-primary-contrast"
                                >
                                    {auth.user?.name?.slice(0, 2).toUpperCase()}
                                </div>
                            </div>
                        </div>
                    </div>
                </header>

                <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8">
                    {flash.success && (
                        <div
                            role="status"
                            className="mb-4 flex items-center gap-2.5 rounded border border-success/30 border-l-3 border-l-success bg-success-soft px-4 py-3 text-sm text-text"
                        >
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                            <span>{flash.success}</span>
                        </div>
                    )}
                    {flash.error && (
                        <div
                            role="alert"
                            className="mb-4 flex items-center gap-2.5 rounded border border-danger/30 border-l-3 border-l-danger bg-danger-soft px-4 py-3 text-sm text-text"
                        >
                            <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                            <span>{flash.error}</span>
                        </div>
                    )}
                    {flash.warning && (
                        <div
                            role="status"
                            className="mb-4 flex items-center gap-2.5 rounded border border-warning/30 border-l-3 border-l-warning bg-warning-soft px-4 py-3 text-sm text-text"
                        >
                            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                            <span>{flash.warning}</span>
                        </div>
                    )}

                    {children}
                </main>

                <footer className="border-t border-border bg-surface px-4 py-3 text-xs text-muted sm:px-6 lg:px-8">
                    <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                        <span className="flex items-center gap-1.5">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                            <span>{app.disclaimer}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 rounded border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-text">
                            <Cpu className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            SolarCalc Engine v{app.engine_version}
                        </span>
                    </div>
                </footer>
            </div>
        </div>
    );
}
