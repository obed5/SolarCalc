import React from 'react';
import { Link } from '@inertiajs/react';
import { BookOpen } from '@/components/ui/icons';
import { Badge } from '@/components/ui/Primitives';
import { routeUrl } from '@/lib/ziggy';
import type { StandardRef } from '@/types';

export const ROLE_TONES = { applied: 'success', method: 'info', verify: 'warning' } as const;

export const standardUrl = (id: string) => `${routeUrl('standards.index')}#${id}`;

/** Normes d'un dimensionnement, avec un lien vers leur fiche dans le livre des normes. */
export function StandardRefs({ standards, title = 'Normes de ce calcul' }: { standards: StandardRef[]; title?: string }) {
    if (standards.length === 0) return null;

    return (
        <div className="rounded border border-border bg-bg p-3 text-xs">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-text">
                <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                {title}
            </div>
            <ul className="space-y-1.5">
                {standards.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <Link href={standardUrl(s.id)} className="font-semibold text-primary underline underline-offset-2" title={s.title}>
                            {s.code}
                        </Link>
                        <span className="text-muted">{s.edition}</span>
                        <span className="text-text">{s.use}</span>
                        <Badge tone={ROLE_TONES[s.role]}>{s.role_label}</Badge>
                    </li>
                ))}
            </ul>
        </div>
    );
}
