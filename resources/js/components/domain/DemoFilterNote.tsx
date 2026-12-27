import { Link } from '@inertiajs/react';

/** Rappelle qu'une liste ouverte depuis le tableau de bord exclut la démonstration. */
export function DemoFilterNote({ active, href }: { active: boolean; href: string }) {
    if (!active) return null;

    return (
        <p className="text-xs text-muted">
            Sans les projets de démonstration.{' '}
            <Link href={href} className="font-semibold text-primary hover:underline">
                Tout afficher
            </Link>
        </p>
    );
}
