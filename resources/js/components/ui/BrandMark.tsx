import { usePage } from '@inertiajs/react';
import type { SharedPageProps } from '@/types';

/** Marque « Planche Vive » : soleil-repère tracé au trait, couleur d'action du thème. */
export function BrandMark({ size = 22, className = '' }: { size?: number; className?: string }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--brand-primary)"
            strokeWidth="2"
            aria-hidden="true"
            className={className}
        >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
    );
}

export function BrandLockup({ subtitle }: { subtitle?: string }) {
    const { app } = usePage<SharedPageProps>().props;

    return (
        <div className="flex items-center gap-2.5">
            <BrandMark size={26} />
            <div>
                <div className="font-heading text-lg leading-none font-extrabold tracking-tight">{app.name}</div>
                {subtitle && <div className="mono-label mt-1">{subtitle}</div>}
            </div>
        </div>
    );
}
