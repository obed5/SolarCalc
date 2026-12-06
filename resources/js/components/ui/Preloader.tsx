import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';

export interface PreloaderProps {
    label?: string;
    sublabel?: string;
    variant?: 'fullscreen' | 'overlay' | 'inline';
    className?: string;
}

function HeliotechEmblem({ size = 56 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
        >
            {/* Outer drafting reticle */}
            <circle cx="32" cy="32" r="28" stroke="var(--brand-border-strong)" strokeWidth="1.25" strokeDasharray="3 3" />
            {/* Primary petrol technical ring */}
            <circle cx="32" cy="32" r="22" stroke="var(--brand-primary)" strokeWidth="1.5" strokeOpacity="0.22" />
            {/* Animated solar copper azimuth arc */}
            <g className="sc-preloader-orbit">
                <circle
                    cx="32"
                    cy="32"
                    r="22"
                    stroke="var(--brand-accent)"
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeDasharray="36 105"
                />
                <circle cx="32" cy="10" r="3" fill="var(--brand-accent)" />
            </g>
            {/* Inner PV cell matrix */}
            <rect
                x="23"
                y="23"
                width="18"
                height="18"
                rx="2"
                fill="var(--brand-primary-soft)"
                stroke="var(--brand-primary)"
                strokeWidth="1.6"
            />
            <line x1="32" y1="23" x2="32" y2="41" stroke="var(--brand-primary)" strokeWidth="1.1" />
            <line x1="23" y1="32" x2="41" y2="32" stroke="var(--brand-primary)" strokeWidth="1.1" />
            {/* Crosshair ticks */}
            <line x1="32" y1="2" x2="32" y2="6" stroke="var(--brand-primary)" strokeWidth="1.4" />
            <line x1="32" y1="58" x2="32" y2="62" stroke="var(--brand-primary)" strokeWidth="1.4" />
            <line x1="2" y1="32" x2="6" y2="32" stroke="var(--brand-primary)" strokeWidth="1.4" />
            <line x1="58" y1="32" x2="62" y2="32" stroke="var(--brand-primary)" strokeWidth="1.4" />
        </svg>
    );
}

/**
 * Preloader technique « Atelier Héliotechnique » (fullscreen, overlay ou inline).
 */
export function Preloader({
    label = 'Chargement de l’espace d’ingénierie…',
    sublabel = 'SOLARCALC · MOTEUR PV & IEC',
    variant = 'inline',
    className = '',
}: PreloaderProps) {
    if (variant === 'inline') {
        return (
            <div
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-3 rounded border border-border bg-surface px-4 py-3 ${className}`}
            >
                <HeliotechEmblem size={36} />
                <div className="min-w-0">
                    <div className="font-heading text-sm font-semibold text-text">{label}</div>
                    {sublabel && <div className="font-mono text-[11px] tracking-wider text-muted">{sublabel}</div>}
                </div>
            </div>
        );
    }

    const wrapperClasses =
        variant === 'fullscreen'
            ? 'fixed inset-0 z-[9999] flex items-center justify-center bg-tech-grid p-6'
            : 'fixed inset-0 z-50 flex items-center justify-center bg-sidebar/35 backdrop-blur-[1.5px] p-6';

    return (
        <div role="status" aria-live="polite" aria-busy="true" className={`${wrapperClasses} ${className}`}>
            <div className="heliotech-top-bar w-full max-w-xs rounded border border-border bg-surface p-6 text-center shadow-overlay">
                <div className="flex justify-center">
                    <HeliotechEmblem size={60} />
                </div>
                <div className="mt-4 font-heading text-base font-bold tracking-tight text-text">{label}</div>
                {sublabel && (
                    <div className="mt-1 font-mono text-[10px] font-medium tracking-widest text-muted uppercase">
                        {sublabel}
                    </div>
                )}
                <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-surface-raised">
                    <div className="sc-preloader-sweep h-full w-2/5 rounded-full bg-accent" />
                </div>
            </div>
        </div>
    );
}

/**
 * Preloader automatique lors des transitions Inertia ou calculs serveur (> 180 ms).
 */
export function NavigationPreloader({ delayMs = 180 }: { delayMs?: number }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | null = null;

        const stopStart = router.on('start', () => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => setVisible(true), delayMs);
        });

        const stopFinish = router.on('finish', () => {
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
            setVisible(false);
        });

        return () => {
            if (timer) clearTimeout(timer);
            stopStart();
            stopFinish();
        };
    }, [delayMs]);

    if (!visible) return null;

    return (
        <Preloader
            variant="overlay"
            label="Chargement en cours…"
            sublabel="SYNCHRONISATION DES DONNÉES"
        />
    );
}

export default Preloader;
