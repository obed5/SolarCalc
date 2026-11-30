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
