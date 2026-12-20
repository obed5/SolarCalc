import { useCallback, useEffect, useState } from 'react';

/** Thèmes « Planche Vive » : `dark` = Planche (cyanotype), `light` = Papier / Plein jour. */
export type ThemeName = 'dark' | 'light';

const STORAGE_KEY = 'sc-theme';

export function currentTheme(): ThemeName {
    if (typeof document === 'undefined') return 'light';
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: ThemeName): void {
    const root = document.documentElement;
    if (theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    try {
        window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
        // stockage indisponible (navigation privée) : le thème reste appliqué pour la session
    }
    window.dispatchEvent(new CustomEvent<ThemeName>('sc-theme-change', { detail: theme }));
}

const PLANCHE_ROLES = ['super_admin', 'admin', 'engineer'];

/** Thème par défaut d'un rôle (docs/DESIGN.md §12) : Planche pour l'ingénierie, Papier sinon. */
export function defaultThemeForRoles(roles: string[] | undefined): ThemeName {
    return roles?.some((r) => PLANCHE_ROLES.includes(r)) ? 'dark' : 'light';
}

/**
 * Applique le thème par défaut du rôle tant que l'utilisateur n'a rien choisi.
 * Nécessaire après une connexion Inertia (pas de rechargement du gabarit Blade).
 */
export function applyRoleDefault(roles: string[] | undefined): void {
    let stored: string | null = null;
    try {
        stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
        stored = null;
    }
    if (stored === 'dark' || stored === 'light') return;
    const theme = defaultThemeForRoles(roles);
    const root = document.documentElement;
    if (theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    window.dispatchEvent(new CustomEvent<ThemeName>('sc-theme-change', { detail: theme }));
}

/** Thème courant, synchronisé entre les composants (en-tête, graphiques…). */
export function useTheme(): [ThemeName, (theme: ThemeName) => void] {
    const [theme, setTheme] = useState<ThemeName>(currentTheme);

    useEffect(() => {
        const onChange = (e: Event) => setTheme((e as CustomEvent<ThemeName>).detail);
        window.addEventListener('sc-theme-change', onChange);
        return () => window.removeEventListener('sc-theme-change', onChange);
    }, []);

    const set = useCallback((next: ThemeName) => applyTheme(next), []);
    return [theme, set];
}
