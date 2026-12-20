import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Plus as Add, Search } from '@/components/ui/icons';
import type { ApplianceTemplate } from '@/types';
import { APPLIANCE_CATEGORY_LABELS, formatNumber } from '@/lib/format';
import { routeUrl } from '@/lib/ziggy';

/** Normalise pour une recherche tolérante (accents, casse). */
const norm = (s: string) =>
    s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

const PERIOD_LABELS: Record<ApplianceTemplate['period'], string> = { day: 'jour', night: 'nuit', all: 'jour et nuit' };

/**
 * Sélecteur de la bibliothèque d'appareils : recherche + filtre par catégorie, un clic ajoute l'appareil.
 * Les valeurs sont un point de départ : l'utilisateur les ajuste ensuite.
 */
export function ApplianceLibraryPicker({
    templates,
    onPick,
    heightClass = 'max-h-64',
}: {
    templates: ApplianceTemplate[];
    onPick: (t: ApplianceTemplate) => void;
    heightClass?: string;
}) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');

    const categories = useMemo(() => Array.from(new Set(templates.map((t) => t.category))), [templates]);
    const filtered = useMemo(() => {
        const q = norm(query.trim());
        return templates.filter((t) => (!category || t.category === category) && (!q || norm(t.name).includes(q)));
    }, [templates, query, category]);

    if (templates.length === 0) {
        return (
            <p className="text-xs text-muted">
                La bibliothèque d’appareils est vide.{' '}
                <Link href={routeUrl('appliance-library.index')} className="font-semibold text-primary hover:underline">
                    L’ouvrir pour ajouter des appareils
                </Link>
            </p>
        );
    }

    return (
        <div className="rounded border border-border bg-surface">
            <div className="flex flex-col gap-2 border-b border-border p-2.5 sm:flex-row sm:items-center">
                <label className="relative flex-1">
                    <span className="sr-only">Rechercher un appareil</span>
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Rechercher : frigo, pompe, LED, climatiseur…"
                        className="w-full rounded border border-border-strong bg-surface py-1.5 pr-2 pl-8 text-sm text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                    />
                </label>
                <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    aria-label="Filtrer par catégorie"
                    className="rounded border border-border-strong bg-surface py-1.5 pr-7 pl-2 text-sm text-text"
                >
                    <option value="">Toutes catégories</option>
                    {categories.map((c) => (
                        <option key={c} value={c}>
                            {APPLIANCE_CATEGORY_LABELS[c] ?? c}
                        </option>
                    ))}
                </select>
            </div>
            <ul className={`${heightClass} divide-y divide-border overflow-y-auto`} aria-label="Appareils de la bibliothèque">
                {filtered.length === 0 && <li className="p-3 text-xs text-muted">Aucun appareil ne correspond.</li>}
                {filtered.map((t) => (
                    <li key={t.id}>
                        <button
                            type="button"
                            onClick={() => onPick(t)}
                            className="group flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-text">{t.name}</span>
                                <span className="block font-mono text-[11px] text-muted">
                                    {formatNumber(t.rated_power_w, 0)} W · {formatNumber(t.daily_hours, 2)} h/j ({PERIOD_LABELS[t.period]})
                                    {t.load_type === 'DC' ? ' · courant continu' : ''}
                                </span>
                            </span>
                            <span className="hidden text-[11px] text-muted sm:block">{APPLIANCE_CATEGORY_LABELS[t.category] ?? t.category}</span>
                            <Add className="h-4 w-4 shrink-0 text-muted group-hover:text-primary" aria-hidden="true" />
                            <span className="sr-only">Ajouter</span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}
