import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Asleep,
    Book as BookOpen,
    Box,
    Plug,
    Calculator,
    CheckmarkFilled,
    ChevronDown,
    Close,
    Dashboard,
    Document,
    ErrorFilled,
    Flash,
    Folder,
    Light,
    Logout,
    OverflowMenuHorizontal,
    Receipt,
    Search,
    Security,
    Settings,
    UserMultiple,
    WarningAltFilled,
} from '@carbon/icons-react';
import type { SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';
import { applyRoleDefault, useTheme } from '@/lib/theme';
import { DemoBadge } from '@/components/ui/Primitives';

type IconType = React.ComponentType<{ className?: string; size?: number | string }>;

interface NavItem {
    label: string;
    href: string;
    icon: IconType;
    activeMatch: string;
}

interface NavMenu {
    key: string;
    label: string;
    items: NavItem[];
}

const ROLE_LABELS: Record<string, string> = {
    super_admin: 'Super Admin',
    admin: 'Administrateur',
    engineer: 'Ingénieur',
    technician: 'Technicien',
    viewer: 'Lecteur',
};

const FLASH_STYLES = {
    success: { box: 'bg-success-soft shadow-[inset_3px_0_0_var(--brand-success)]', icon: 'text-success', Icon: CheckmarkFilled },
    danger: { box: 'bg-danger-soft shadow-[inset_3px_0_0_var(--brand-danger)]', icon: 'text-danger', Icon: ErrorFilled },
    warning: { box: 'bg-warning-soft shadow-[inset_3px_0_0_var(--brand-warning)]', icon: 'text-warning', Icon: WarningAltFilled },
} as const;

function isActive(currentPath: string, match: string): boolean {
    return currentPath === match || currentPath.startsWith(`${match}/`);
}

function useDismiss(open: boolean, ref: React.RefObject<HTMLElement | null>, close: () => void) {
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) close();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') close();
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open, ref, close]);
}

/** Menu déroulant accessible de la barre haute (bouton + liste de liens). */
function HeaderMenu({ menu, currentPath }: { menu: NavMenu; currentPath: string }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const listId = useId();
    const active = menu.items.some((i) => isActive(currentPath, i.activeMatch));
    useDismiss(open, ref, () => setOpen(false));

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setOpen((v) => !v)}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded px-3 text-sm transition ${
                    active || open ? 'bg-surface font-bold text-text' : 'text-muted hover:text-text'
                }`}
            >
                {menu.label}
                <ChevronDown size={14} aria-hidden="true" className={`transition ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <ul id={listId} className="absolute top-full left-0 z-40 mt-1 min-w-[240px] border border-border bg-surface py-1 shadow-overlay">
                    {menu.items.map((item) => {
                        const Icon = item.icon;
                        const current = isActive(currentPath, item.activeMatch);
                        return (
                            <li key={item.href}>
                                <Link
                                    href={item.href}
                                    onClick={() => setOpen(false)}
                                    aria-current={current ? 'page' : undefined}
                                    className={`flex min-h-[40px] items-center gap-3 px-3 text-sm transition ${
                                        current
                                            ? 'bg-primary-soft font-bold text-text shadow-[inset_3px_0_0_var(--brand-primary)]'
                                            : 'text-text hover:bg-surface-raised'
                                    }`}
                                >
                                    <Icon size={16} aria-hidden="true" className="shrink-0 text-annotation" />
                                    {item.label}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

const normalize = (v: string) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Palette Ctrl K : recherche parmi les destinations existantes (aucune action nouvelle). */
function CommandPalette({ open, onClose, items }: { open: boolean; onClose: () => void; items: NavItem[] }) {
    const [query, setQuery] = useState('');
    const [index, setIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const titleId = useId();

    const results = useMemo(() => items.filter((i) => normalize(i.label).includes(normalize(query.trim()))), [items, query]);

    useEffect(() => {
        if (open) {
            setQuery('');
            setIndex(0);
            requestAnimationFrame(() => inputRef.current?.focus());
        }
    }, [open]);

    if (!open) return null;

    const go = (item: NavItem | undefined) => {
        if (!item) return;
        onClose();
        router.visit(item.href);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-sidebar/70 px-4 pt-[12vh]"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-lg border border-border bg-surface shadow-overlay">
                <h2 id={titleId} className="sr-only">
                    Rechercher une page
                </h2>
                <div className="flex items-center gap-3 border-b border-border px-4">
                    <Search size={18} aria-hidden="true" className="text-muted" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setIndex(0);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') onClose();
                            if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setIndex((i) => Math.min(i + 1, results.length - 1));
                            }
                            if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setIndex((i) => Math.max(i - 1, 0));
                            }
                            if (e.key === 'Enter') go(results[index]);
                        }}
                        placeholder="Aller à… (projets, devis, catalogue)"
                        role="combobox"
                        aria-expanded="true"
                        aria-label="Rechercher une page"
                        aria-controls="sc-palette-results"
                        aria-activedescendant={results[index] ? `sc-palette-${index}` : undefined}
                        className="min-h-[52px] w-full bg-transparent text-base text-text outline-none placeholder:text-muted"
                    />
                    <span className="mono-label">Échap</span>
                </div>
                <ul id="sc-palette-results" role="listbox" className="max-h-[50vh] overflow-y-auto py-1">
                    {results.length === 0 && <li className="px-4 py-3 text-sm text-muted">Aucune page ne correspond.</li>}
                    {results.map((item, i) => {
                        const Icon = item.icon;
                        return (
                            <li
                                key={item.href}
                                id={`sc-palette-${i}`}
                                role="option"
                                aria-selected={i === index}
                                onMouseEnter={() => setIndex(i)}
                                onClick={() => go(item)}
                                className={`flex min-h-[42px] cursor-pointer items-center gap-3 px-4 text-sm text-text ${i === index ? 'bg-primary-soft' : ''}`}
                            >
                                <Icon size={16} aria-hidden="true" className="text-annotation" />
                                <span className="flex-1">{item.label}</span>
                                {i === index && <span className="mono-label">Entrée</span>}
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}

function ThemeToggle() {
    const [theme, setTheme] = useTheme();
    const dark = theme === 'dark';
    return (
        <button
            type="button"
            onClick={() => setTheme(dark ? 'light' : 'dark')}
            title={dark ? 'Passer en Plein jour (thème clair)' : 'Passer en Planche (thème sombre)'}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded border border-border px-2.5 text-text transition hover:bg-surface"
        >
            {dark ? <Light size={16} aria-hidden="true" /> : <Asleep size={16} aria-hidden="true" />}
            <span className="mono-label text-text">{dark ? 'Plein jour' : 'Planche'}</span>
        </button>
    );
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
    const [moreOpen, setMoreOpen] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [userOpen, setUserOpen] = useState(false);
    const userRef = useRef<HTMLDivElement>(null);
    const currentPath = page.url.split('?')[0] ?? '';
    useDismiss(userOpen, userRef, () => setUserOpen(false));

    const perms = auth.user?.permissions;
    const canAccessAdmin =
        hasPermission(perms, 'users.manage') ||
        hasPermission(perms, 'norms.manage') ||
        hasPermission(perms, 'settings.manage') ||
        hasPermission(perms, 'backups.manage') ||
        hasPermission(perms, 'activity_logs.view');
    const canQuickSize = hasPermission(perms, 'studies.run') && hasPermission(perms, 'quotations.manage');

    const dashboardItem: NavItem = { label: 'Tableau de bord', href: routeUrl('dashboard'), icon: Dashboard, activeMatch: '/dashboard' };
    const quickItem: NavItem = { label: 'Dimensionnement rapide', href: routeUrl('quick-sizing.create'), icon: Flash, activeMatch: '/quick-sizing' };
    const projectsItem: NavItem = { label: 'Projets & bâtiments', href: routeUrl('projects.index'), icon: Folder, activeMatch: '/projects' };
    const calculatorsItem: NavItem = { label: 'Calculateurs rapides', href: '/calculators', icon: Calculator, activeMatch: '/calculators' };
    const quotationsItem: NavItem = { label: 'Devis USD / CDF', href: routeUrl('quotations.index'), icon: Document, activeMatch: '/quotations' };
    const adminItem: NavItem = { label: 'Administration', href: routeUrl('admin.index'), icon: Settings, activeMatch: '/admin' };

    const menus: NavMenu[] = [
        { key: 'studies', label: 'Études', items: [projectsItem, ...(canQuickSize ? [quickItem] : []), calculatorsItem] },
        {
            key: 'sales',
            label: 'Ventes',
            items: [
                { label: 'Clients', href: routeUrl('clients.index'), icon: UserMultiple, activeMatch: '/clients' },
                quotationsItem,
                ...(hasPermission(perms, 'quotations.view')
                    ? [{ label: 'Factures & paiements', href: routeUrl('invoices.index'), icon: Receipt, activeMatch: '/invoices' }]
                    : []),
            ],
        },
        {
            key: 'resources',
            label: 'Ressources',
            items: [
                { label: 'Catalogue matériel', href: routeUrl('catalog.index'), icon: Box, activeMatch: '/catalog' },
                { label: 'Bibliothèque d’appareils', href: routeUrl('appliance-library.index'), icon: Plug, activeMatch: '/appliance-library' },
                { label: 'Livre des normes', href: routeUrl('standards.index'), icon: BookOpen, activeMatch: '/standards' },
                { label: 'Rapports & exports', href: routeUrl('reports.index'), icon: Document, activeMatch: '/reports' },
            ],
        },
    ];

    const allItems: NavItem[] = [dashboardItem, ...menus.flatMap((m) => m.items), ...(canAccessAdmin ? [adminItem] : [])];
    const tabItems: NavItem[] = [
        { ...dashboardItem, label: 'Accueil' },
        canQuickSize ? { ...quickItem, label: 'Rapide' } : { ...calculatorsItem, label: 'Calculs' },
        { ...projectsItem, label: 'Projets' },
        { ...quotationsItem, label: 'Devis' },
    ];

    const primaryRole = auth.user?.roles[0] ? ROLE_LABELS[auth.user.roles[0]] ?? auth.user.roles[0] : 'Utilisateur';
    const initials = auth.user?.name?.slice(0, 2).toUpperCase() ?? '—';

    const rolesKey = auth.user?.roles.join(',') ?? '';
    useEffect(() => {
        applyRoleDefault(rolesKey ? rolesKey.split(',') : undefined);
    }, [rolesKey]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen(true);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const logout = () => router.post('/logout');
    const flashes = [
        { key: 'success', tone: 'success' as const, text: flash.success },
        { key: 'error', tone: 'danger' as const, text: flash.error },
        { key: 'warning', tone: 'warning' as const, text: flash.warning },
    ].filter((f) => f.text);

    const topLinkClass = (match: string) =>
        `inline-flex min-h-[36px] items-center rounded px-3 text-sm transition ${
            isActive(currentPath, match) ? 'bg-surface font-bold text-text' : 'text-muted hover:text-text'
        }`;

    return (
        <div className="flex min-h-screen flex-col bg-bg text-text">
            <a
                href="#contenu"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-surface focus:px-3 focus:py-2 focus:text-sm"
            >
                Aller au contenu
            </a>

            <header className="sticky top-0 z-30 border-b border-border bg-surface-raised">
                <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
                    <Link href={dashboardItem.href} className="mr-3 flex items-center gap-2" aria-label={`${app.name} — tableau de bord`}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" aria-hidden="true">
                            <circle cx="12" cy="12" r="4" />
                            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                        </svg>
                        <span className="font-heading text-base font-extrabold tracking-tight">{app.name}</span>
                    </Link>

                    <nav aria-label="Navigation principale" className="hidden items-center gap-1 lg:flex">
                        <Link
                            href={dashboardItem.href}
                            aria-current={isActive(currentPath, dashboardItem.activeMatch) ? 'page' : undefined}
                            className={topLinkClass(dashboardItem.activeMatch)}
                        >
                            Tableau de bord
                        </Link>
                        {menus.map((m) => (
                            <HeaderMenu key={m.key} menu={m} currentPath={currentPath} />
                        ))}
                        {canAccessAdmin && (
                            <Link
                                href={adminItem.href}
                                aria-current={isActive(currentPath, adminItem.activeMatch) ? 'page' : undefined}
                                className={topLinkClass(adminItem.activeMatch)}
                            >
                                Administration
                            </Link>
                        )}
                    </nav>

                    <div className="ml-auto flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setPaletteOpen(true)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded border border-border px-2.5 text-text transition hover:bg-surface"
                            aria-label="Rechercher une page (Ctrl K)"
                        >
                            <Search size={16} aria-hidden="true" />
                            <span className="mono-label hidden text-text md:inline">Ctrl K</span>
                        </button>
                        <span className="hidden sm:inline-flex">
                            <ThemeToggle />
                        </span>
                        <div ref={userRef} className="relative">
                            <button
                                type="button"
                                aria-expanded={userOpen}
                                onClick={() => setUserOpen((v) => !v)}
                                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface font-mono text-xs font-semibold text-text ring-1 ring-border"
                                aria-label={`Compte de ${auth.user?.name ?? 'l’utilisateur'}`}
                            >
                                {initials}
                            </button>
                            {userOpen && (
                                <div className="absolute top-full right-0 z-40 mt-2 w-64 border border-border bg-surface shadow-overlay">
                                    <div className="border-b border-border px-4 py-3">
                                        <div className="text-sm font-bold">{auth.user?.name}</div>
                                        <div className="mono-label mt-0.5">{primaryRole}</div>
                                    </div>
                                    <div className="border-b border-border px-4 py-3 text-xs">
                                        <div className="mono-label">Organisation</div>
                                        <div className="mt-0.5 flex items-center justify-between gap-2">
                                            <span className="truncate">{auth.user?.organization?.name ?? 'Espace global'}</span>
                                            <span className="font-mono">{auth.user?.organization?.default_currency ?? 'USD'}</span>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={logout}
                                        className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-4 text-sm text-text hover:bg-surface-raised"
                                    >
                                        <Logout size={16} aria-hidden="true" />
                                        Déconnexion
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            <div className="border-b border-border">
                <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="font-heading text-xl font-extrabold tracking-tight text-text sm:text-2xl">{title}</h1>
                            {auth.user?.organization?.is_demo && <DemoBadge />}
                        </div>
                        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
                    </div>
                    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                </div>
            </div>

            <main id="contenu" className="flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-6">
                {flashes.map(({ key, tone, text }) => {
                    const s = FLASH_STYLES[tone];
                    return (
                        <div
                            key={key}
                            role={tone === 'danger' ? 'alert' : 'status'}
                            className={`mb-4 flex items-center gap-2.5 border border-border px-4 py-3 text-sm text-text ${s.box}`}
                        >
                            <s.Icon size={16} aria-hidden="true" className={`shrink-0 ${s.icon}`} />
                            <span>{text}</span>
                        </div>
                    );
                })}

                {children}
            </main>

            <footer className="hidden border-t border-border px-4 py-3 text-xs text-muted sm:px-6 lg:block lg:px-8">
                <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                    <span className="flex items-center gap-1.5">
                        <Security size={16} aria-hidden="true" className="shrink-0 text-annotation" />
                        <span>{app.disclaimer}</span>
                    </span>
                    <span className="mono-label">Moteur de calcul v{app.engine_version}</span>
                </div>
            </footer>

            <nav aria-label="Navigation mobile" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-border bg-surface lg:hidden">
                {tabItems.map((item) => {
                    const Icon = item.icon;
                    const current = isActive(currentPath, item.activeMatch);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={current ? 'page' : undefined}
                            className={`flex flex-1 flex-col items-center justify-center gap-1 text-[11px] ${
                                current ? 'font-bold text-text shadow-[inset_0_3px_0_var(--brand-primary)]' : 'text-muted'
                            }`}
                        >
                            <Icon size={20} aria-hidden="true" />
                            {item.label}
                        </Link>
                    );
                })}
                <button
                    type="button"
                    onClick={() => setMoreOpen(true)}
                    aria-expanded={moreOpen}
                    className="flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] text-muted"
                >
                    <OverflowMenuHorizontal size={20} aria-hidden="true" />
                    Plus
                </button>
            </nav>

            {moreOpen && (
                <div className="fixed inset-0 z-50 flex items-end lg:hidden" role="dialog" aria-modal="true" aria-label="Toutes les rubriques">
                    <div className="fixed inset-0 bg-sidebar/70" onClick={() => setMoreOpen(false)} />
                    <div className="relative max-h-[85vh] w-full overflow-y-auto border-t border-border bg-surface pb-4">
                        <div className="flex items-center justify-between border-b border-border px-4 py-3">
                            <span className="mono-label">Toutes les rubriques</span>
                            <button
                                type="button"
                                onClick={() => setMoreOpen(false)}
                                aria-label="Fermer"
                                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded text-text hover:bg-surface-raised"
                            >
                                <Close size={20} aria-hidden="true" />
                            </button>
                        </div>
                        {[{ key: 'home', label: 'Général', items: [dashboardItem, ...(canAccessAdmin ? [adminItem] : [])] }, ...menus].map((m) => (
                            <div key={m.key} className="px-4 pt-3">
                                <div className="mono-label pb-1">{m.label}</div>
                                {m.items.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setMoreOpen(false)}
                                            className="flex min-h-[46px] items-center gap-3 border-b border-border text-sm text-text"
                                        >
                                            <Icon size={18} aria-hidden="true" className="text-annotation" />
                                            {item.label}
                                        </Link>
                                    );
                                })}
                            </div>
                        ))}
                        <div className="flex items-center justify-between gap-2 px-4 pt-4">
                            <ThemeToggle />
                            <button
                                type="button"
                                onClick={logout}
                                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded border border-border px-3 text-sm text-text"
                            >
                                <Logout size={16} aria-hidden="true" />
                                Déconnexion
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={allItems} />
        </div>
    );
}
