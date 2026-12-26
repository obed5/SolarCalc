import data from './city-solar-data.json';
import { formatNumber } from '@/lib/format';

export interface City {
    name: string;
    region: string;
    country: string;
    latitude: number;
    longitude: number;
    altitude_m: number;
    /** Rayonnement global horizontal moyen, en kWh/m²/jour (= heures de soleil pic). */
    hsp_annual: number;
    /** De janvier à décembre. */
    hsp_monthly: number[];
    /** Extrêmes de la période ; null quand le relief rend la maille NASA non représentative. */
    temp_min_c: number | null;
    temp_max_c: number | null;
}

export const CITIES: City[] = data.cities;

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function findCity(name: string): City | null {
    const wanted = name.trim().toLowerCase();
    return CITIES.find((c) => c.name.toLowerCase() === wanted) ?? null;
}

export function worstMonth(city: City): { hsp: number; month: string } {
    const hsp = Math.min(...city.hsp_monthly);
    return { hsp, month: MONTHS[city.hsp_monthly.indexOf(hsp)] };
}

/** « worst_month » : dimensionnement prudent ; « annual » : fiche projet. */
export type HspBasis = 'worst_month' | 'annual';

type Slot = 'hsp' | 'monthly' | 'source' | 'tempMin' | 'tempMax' | 'latitude' | 'longitude' | 'altitude';

/** Valeurs proposées, sous forme de texte de champ ; vide = rien de fiable à proposer. */
export function cityProposal(name: string, basis: HspBasis): (Record<Exclude<Slot, 'monthly'>, string> & { monthly: number[] }) | null {
    const city = findCity(name);
    if (!city) return null;
    const worst = worstMonth(city);
    // Arrondis du côté prudent : moins de soleil, minimum plus froid, maximum plus chaud.
    const down = (v: number, step: number) => String(Number((Math.floor(v / step + 1e-9) * step).toFixed(2)));
    const up = (v: number, step: number) => String(Number((Math.ceil(v / step - 1e-9) * step).toFixed(2)));

    return {
        hsp: down(basis === 'annual' ? city.hsp_annual : worst.hsp, 0.01),
        monthly: city.hsp_monthly,
        source: `${data.source} ${data.period}, ${city.name}, ${basis === 'annual' ? 'moyenne annuelle' : `mois le plus faible (${worst.month})`}`,
        tempMin: city.temp_min_c === null ? '' : down(city.temp_min_c, 0.5),
        tempMax: city.temp_max_c === null ? '' : up(city.temp_max_c, 0.5),
        latitude: String(city.latitude),
        longitude: String(city.longitude),
        altitude: String(city.altitude_m),
    };
}

/** Correspondance entre les valeurs proposées et les champs du formulaire. */
export type SolarFields<T> = Partial<Record<Slot, keyof T & string>> & { hsp: keyof T & string; source: keyof T & string };

/**
 * Changement de ville dans un formulaire de création : remplit les champs vides et remplace les valeurs
 * proposées pour la ville précédente. Une valeur saisie à la main n'est jamais modifiée.
 */
export function changeCity<T extends { city: string; country: string }>(form: T, city: string, fields: SolarFields<T>, basis: HspBasis): T {
    const before = cityProposal(form.city, basis);
    const after = cityProposal(city, basis);
    const next: Record<string, unknown> = { ...form, city, country: findCity(city)?.country ?? form.country };
    const free = (slot: Slot) => {
        const value = String(form[fields[slot] as keyof T] ?? '');
        return value === '' || value === String(before?.[slot]);
    };

    for (const slot of Object.keys(fields) as Slot[]) {
        // La source et les 12 mois décrivent la HSP : ils ne sont proposés qu'avec elle.
        if (free(slot) && ((slot !== 'source' && slot !== 'monthly') || free('hsp'))) next[fields[slot] as string] = after?.[slot] ?? '';
    }
    return next as T;
}

/** Reprise demandée par l'utilisateur : remplace les valeurs actuelles par celles de la ville. */
export function applyCity<T extends { city: string }>(form: T, fields: SolarFields<T>, basis: HspBasis): T {
    const proposal = cityProposal(form.city, basis);
    if (!proposal) return form;
    const next: Record<string, unknown> = { ...form };
    for (const slot of Object.keys(fields) as Slot[]) {
        if (proposal[slot] !== '') next[fields[slot] as string] = proposal[slot];
    }
    return next as T;
}

/** Une HSP retouchée à la main n'est plus décrite par la source proposée ni par les 12 valeurs mensuelles. */
export function changeHsp<T extends { city: string }>(form: T, hsp: string, fields: SolarFields<T>, basis: HspBasis): T {
    const proposal = cityProposal(form.city, basis);
    const next: Record<string, unknown> = { ...form, [fields.hsp]: hsp };
    if (fields.monthly && Number(hsp) !== Number(form[fields.hsp])) next[fields.monthly] = '';
    if (proposal && String(form[fields.source]) === proposal.source && Number(hsp) !== Number(proposal.hsp)) next[fields.source] = '';
    return next as T;
}

export function citySummary(name: string): string | null {
    const city = findCity(name);
    if (!city) return null;
    // Mêmes arrondis que les valeurs reprises dans les champs.
    const hsp = (basis: HspBasis) => formatNumber(Number(cityProposal(name, basis)?.hsp), 2);
    return `${city.name} (${data.source}, ${data.period}) : ${hsp('annual')} h/j en moyenne annuelle, ${hsp('worst_month')} h/j en ${worstMonth(city).month}, mois le plus faible.`;
}
