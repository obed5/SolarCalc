import React, { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    Cpu,
    FileSpreadsheet,
    FileText,
    FolderKanban,
    LayoutDashboard,
    LogOut,
    Menu,
    Package,
    Settings,
    ShieldCheck,
    Sun,
    Users,
    X,
} from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { routeUrl } from '@/lib/ziggy';
import { Badge, DemoBadge } from '@/components/ui/Primitives';

interface NavItem {
    label: string;
    href?: string;
    icon: React.ComponentType<{ className?: string }>;
    activeMatch?: string;
    soon?: string;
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
    const { auth, flash, app } = usePage<SharedPageProps>().props;
    const [mobileOpen, setMobileOpen] = useState(false);
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';

    const navItems: NavItem[] = [
        { label: 'Tableau de bord', href: routeUrl('dashboard'), icon: LayoutDashboard, activeMatch: '/dashboard' },
        { label: 'Clients', href: routeUrl('clients.index'), icon: Users, activeMatch: '/clients' },
        { label: 'Projets & Bâtiments', href: routeUrl('projects.index'), icon: FolderKanban, activeMatch: '/projects' },
        { label: 'Catalogue matériel', href: routeUrl('catalog.index'), icon: Package, activeMatch: '/catalog' },
        { label: 'Devis USD / CDF', href: routeUrl('quotations.index'), icon: FileSpreadsheet, activeMatch: '/quotations' },
        { label: 'Rapports PDF', href: routeUrl('reports.index'), icon: FileText, activeMatch: '/reports' },
        { label: 'Administration', href: routeUrl('admin.index'), icon: Settings, activeMatch: '/admin' },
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
        <nav className="flex-1 space-y-1 px-3 py-4">
            <div className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Ingénierie & Gestion
            </div>
            {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.activeMatch ? currentPath.startsWith(item.activeMatch) : false;

                if (!item.href) {
                    return (
                        <div
                            key={item.label}
                            className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-500"
                            title="Module planifié dans la feuille de route"
                        >
                            <span className="flex items-center gap-3">
                                <Icon className="h-4 w-4 text-slate-600" />
                                <span>{item.label}</span>
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                                {item.soon}
                            </span>
                        </div>
                    );
                }

                return (
                    <Link
                        key={item.label}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                            isActive
                                ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        }`}
                    >
                        <Icon className={`h-4 w-4 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );

    return (
        <div className="flex min-h-screen bg-slate-50">
            {/* Desktop Sidebar */}
            <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-950 text-white lg:flex">
                <div className="flex h-16 items-center gap-3 border-b border-slate-800/80 px-5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow-sm">
                        <Sun className="h-5 w-5" />
                    </div>
                    <div>
                        <div className="text-sm font-bold tracking-tight text-white">SolarCalc</div>
                        <div className="font-mono text-[10px] text-slate-400">
                            Engine v{app.engine_version} · IEC
                        </div>
                    </div>
                </div>

                {renderNav()}

                <div className="border-t border-slate-800 p-4">
                    <div className="rounded-lg bg-slate-900/90 p-3 ring-1 ring-slate-800">
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                            <Building2 className="h-3.5 w-3.5 text-amber-400" />
                            <span className="truncate">{auth.user?.organization?.name ?? 'Global'}</span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                            <span>{primaryRole}</span>
                            <span className="font-mono">{auth.user?.organization?.default_currency ?? 'USD'}</span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-900 hover:text-white"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        Déconnexion
                    </button>
                </div>
            </aside>

            {/* Mobile Drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div className="fixed inset-0 bg-slate-950/70" onClick={() => setMobileOpen(false)} />
                    <div className="relative flex w-64 flex-col bg-slate-950 text-white shadow-xl">
                        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
                            <span className="flex items-center gap-2 text-sm font-bold">
                                <Sun className="h-5 w-5 text-amber-400" /> SolarCalc
                            </span>
                            <button type="button" onClick={() => setMobileOpen(false)} className="text-slate-400">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        {renderNav()}
                    </div>
                </div>
            )}

            {/* Main Content */}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
                    <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setMobileOpen(true)}
                                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                            >
                                <Menu className="h-5 w-5" />
                            </button>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h1 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h1>
                                    {auth.user?.organization?.is_demo && <DemoBadge />}
                                </div>
                                {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            {actions}
                            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
                                <div className="text-right">
                                    <div className="text-xs font-semibold text-slate-800">{auth.user?.name}</div>
                                    <div className="text-[11px] text-slate-500">{primaryRole}</div>
                                </div>
                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-amber-400">
                                    {auth.user?.name?.slice(0, 2).toUpperCase()}
                                </div>
                            </div>
                        </div>
                    </div>
                </header>

                <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
                    {/* Flash banners */}
                    {flash.success && (
                        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span>{flash.success}</span>
                        </div>
                    )}
                    {flash.error && (
                        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                            <span>{flash.error}</span>
                        </div>
                    )}
                    {flash.warning && (
                        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                            <span>{flash.warning}</span>
                        </div>
                    )}

                    {children}
                </main>

                <footer className="border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500 sm:px-6 lg:px-8">
                    <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                        <span className="flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                            {app.disclaimer}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 font-mono text-slate-400">
                            <Cpu className="h-3 w-3" /> SolarCalc Engine v{app.engine_version}
                        </span>
                    </div>
                </footer>
            </div>
        </div>
    );
}
