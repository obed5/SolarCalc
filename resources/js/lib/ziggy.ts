declare global {
    interface Window {
        route: (name: string, params?: Record<string, unknown> | number | string | Array<number | string>, absolute?: boolean) => string;
    }
}

export function routeUrl(
    name: string,
    params?: Record<string, unknown> | number | string | Array<number | string>
): string {
    return window.route(name, params);
}

export function hasPermission(permissions: string[] | undefined, permission: string): boolean {
    if (!permissions) return false;
    return permissions.includes(permission);
}

/** Liste des devis ou des factures, filtrée par statut et, au besoin, sans la démonstration. */
export function salesListUrl(name: 'quotations.index' | 'invoices.index', { status = '', withoutDemo = false }: { status?: string; withoutDemo?: boolean }): string {
    const query = new URLSearchParams({ ...(status ? { status } : {}), ...(withoutDemo ? { demo: '0' } : {}) }).toString();
    return routeUrl(name) + (query ? `?${query}` : '');
}
