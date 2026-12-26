import React from 'react';
import { applyCity, cityProposal, citySummary, findCity, type HspBasis, type SolarFields } from '@/lib/citySolar';

/** Ensoleillement connu de la ville choisie, avec reprise en un clic si les champs contiennent autre chose. */
export function CitySolarNote<T extends { city: string }>({
    form,
    fields,
    basis,
    onApply,
}: {
    form: T;
    fields: SolarFields<T>;
    basis: HspBasis;
    onApply: (next: T) => void;
}) {
    const summary = citySummary(form.city);
    const proposal = cityProposal(form.city, basis);
    if (!summary || !proposal) return null;

    const applied = applyCity(form, fields, basis);
    const differs = Object.values(fields).some((f) => {
        const [a, b] = [String(form[f as keyof T] ?? ''), String(applied[f as keyof T] ?? '')];
        return a !== b && (a === '' || Number.isNaN(Number(a)) || Number(a) !== Number(b));
    });

    return (
        <div className="rounded border border-border bg-surface-raised px-3 py-2 text-xs text-muted" role="status">
            <p>{summary}</p>
            {findCity(form.city)?.temp_min_c === null && (
                <p className="mt-1">Relief marqué : les températures de la NASA ne représentent pas la ville, renseignez-les vous-même.</p>
            )}
            {differs && (
                <button
                    type="button"
                    onClick={() => onApply(applied)}
                    className="mt-1.5 min-h-[28px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                >
                    Reprendre les valeurs de {findCity(form.city)?.name}
                </button>
            )}
        </div>
    );
}
