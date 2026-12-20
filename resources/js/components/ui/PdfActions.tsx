import React, { useState } from 'react';
import { Download, Eye, Printer } from '@/components/ui/icons';

/** Ajoute ?mode=… à l'URL du PDF en gardant ses paramètres existants (ex. ?version=3). */
export function pdfUrl(url: string, mode: 'inline' | 'download'): string {
    const u = new URL(url, window.location.origin);
    u.searchParams.set('mode', mode);
    return u.pathname + u.search;
}

/**
 * Imprime un PDF sans quitter la page : il est chargé dans un cadre invisible puis la boîte
 * d'impression du navigateur s'ouvre. Si le navigateur refuse, le PDF s'ouvre dans un onglet.
 */
export function printPdf(url: string, onDone?: () => void): void {
    const src = pdfUrl(url, 'inline');
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    frame.src = src;
    const fallback = () => window.open(src, '_blank', 'noopener');
    frame.onload = () => {
        // Laisse le lecteur PDF du navigateur s'initialiser avant d'imprimer.
        window.setTimeout(() => {
            try {
                frame.contentWindow?.focus();
                frame.contentWindow?.print();
            } catch {
                fallback();
            }
            onDone?.();
            window.setTimeout(() => frame.remove(), 60_000);
        }, 400);
    };
    frame.onerror = () => {
        fallback();
        onDone?.();
        frame.remove();
    };
    document.body.appendChild(frame);
}

type Variant = 'button' | 'toolbar';

const STYLES: Record<Variant, string> = {
    button: 'inline-flex items-center gap-1.5 rounded border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-text hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60',
    toolbar: 'inline-flex items-center gap-1 rounded bg-sidebar-surface px-2 py-1.5 font-medium hover:opacity-90 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60',
};

/**
 * Trois actions sur un PDF : le voir dans un nouvel onglet, l'imprimer directement, le télécharger.
 * `label` précise le document (ex. « PDF client ») pour les lecteurs d'écran et le bouton Télécharger.
 */
export function PdfActions({ url, label = 'PDF', variant = 'button' }: { url: string; label?: string; variant?: Variant }) {
    const [printing, setPrinting] = useState(false);
    const cls = STYLES[variant];

    return (
        <span className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={label}>
            <a href={pdfUrl(url, 'inline')} target="_blank" rel="noopener" className={cls} title={`Voir le ${label} dans un nouvel onglet`}>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Voir
            </a>
            <button
                type="button"
                className={cls}
                disabled={printing}
                onClick={() => {
                    setPrinting(true);
                    printPdf(url, () => setPrinting(false));
                }}
                title={`Imprimer le ${label}`}
            >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                {printing ? 'Préparation…' : 'Imprimer'}
            </button>
            <a href={pdfUrl(url, 'download')} download className={cls} title={`Télécharger le ${label}`}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
            </a>
        </span>
    );
}
