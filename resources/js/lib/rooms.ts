import type { CatalogRow } from '@/lib/lowVoltage';

/** Règle indicative d'un type de pièce (RoomElectricalEngine::ROOM_TYPES) ; null = à saisir. */
export interface RoomRule {
    label: string;
    sockets: number | null;
    m2_per_socket: number | null;
    sockets_large: number | null;
    large_from_m2: number | null;
    data_outlets: number | null;
    lights: number | null;
}

export type RoomRow = {
    name: string;
    type: string;
    quantity: string;
    area_m2: string;
    distance_m: string;
    sockets: string;
    lights: string;
    switches: string;
    data_outlets: string;
};

export type LoadRow = {
    name: string;
    kind: string;
    quantity: string;
    power_w: string;
    distance_m: string;
    three_phase: boolean;
};

const text = (n: number | null) => (n === null ? '' : String(n));

/** Quantités proposées pour une pièce ; vides quand aucune règle ne s'applique. */
export function proposal(rule: RoomRule, areaM2: number): Pick<RoomRow, 'sockets' | 'lights' | 'switches' | 'data_outlets'> {
    let sockets = rule.sockets;
    if (sockets !== null && rule.m2_per_socket && rule.large_from_m2 !== null) {
        sockets = areaM2 > rule.large_from_m2 ? rule.sockets_large : Math.max(sockets, Math.ceil(areaM2 / rule.m2_per_socket));
    }
    return { sockets: text(sockets), lights: text(rule.lights), switches: text(rule.lights), data_outlets: text(rule.data_outlets) };
}

export function newRoom(type: string, rule: RoomRule, areaM2 = ''): RoomRow {
    return { name: rule.label.split(' / ')[0], type, quantity: '1', area_m2: areaM2, distance_m: '10', ...proposal(rule, Number(areaM2) || 0) };
}

/**
 * Change le type ou la surface. Les quantités suivent la proposition tant que l'utilisateur ne les a pas modifiées.
 */
export function changeRoom(room: RoomRow, patch: Partial<Pick<RoomRow, 'type' | 'area_m2'>>, rules: Record<string, RoomRule>): RoomRow {
    const next = { ...room, ...patch };
    const before = proposal(rules[room.type], Number(room.area_m2) || 0);
    const after = proposal(rules[next.type], Number(next.area_m2) || 0);
    for (const key of ['sockets', 'lights', 'switches', 'data_outlets'] as const) {
        if (room[key] === before[key]) next[key] = after[key];
    }
    if (patch.type && room.name === rules[room.type].label.split(' / ')[0]) next.name = rules[patch.type].label.split(' / ')[0];
    return next;
}

/** Caractéristiques attendues d'une ligne de matériel ; vide pour les prises, boîtes, etc. */
export interface MaterialSpec {
    device?: 'breaker' | 'rcd' | 'spd';
    poles?: string[];
    rating_a?: number | null;
    curve?: string;
    residual_current_ma?: number;
    rcd_type?: string;
    cores?: number;
    section_mm2?: number;
    colors?: string[];
}

/** Catégories du catalogue utiles pour une ligne de matériel. */
export function categoriesFor(key: string): Array<CatalogRow['category']> {
    if (/^(breaker|rcd|main_breaker|surge)/.test(key)) return ['protection'];
    if (/^(cable|wire)/.test(key)) return ['cable'];
    if (/^data/.test(key)) return ['network', 'cable', 'accessory'];
    return ['accessory'];
}

const DEVICES = {
    breaker: (t: string) => t.startsWith('disjoncteur') && !t.includes('différentiel') && !/\bdc\b/.test(t),
    rcd: (t: string) => t.startsWith('interrupteur différentiel'),
    spd: (t: string) => t.startsWith('parafoudre') && !/\bdc\b/.test(t),
};

/**
 * « match » : toutes les caractéristiques de la fiche conviennent. « partial » : rien ne s'y oppose, mais la fiche
 * est incomplète. null : une caractéristique ne convient pas.
 */
export function compatibility(spec: MaterialSpec | [], item: CatalogRow): 'match' | 'partial' | null {
    const want = spec as MaterialSpec;
    const have = (item.specs_json ?? {}) as Record<string, unknown>;
    if (want.device && have.current_type === 'DC') return null;
    const checks: Array<[wanted: unknown, key: string, ok: (value: string) => boolean]> = [
        [want.device, 'device_type', (v) => DEVICES[want.device!](v.toLowerCase())],
        [want.poles, 'poles', (v) => want.poles!.includes(v.replace(/^(\d)P$/, '$1'))],
        [want.rating_a, 'rating_a', (v) => Number(v) === want.rating_a],
        [want.curve, 'curve', (v) => v.toUpperCase() === want.curve],
        [want.residual_current_ma, 'residual_current_ma', (v) => Number(v) === want.residual_current_ma],
        [want.rcd_type, 'rcd_type', (v) => v.toUpperCase() === want.rcd_type || (want.rcd_type === 'AC' && v.toUpperCase() === 'A')],
        [want.cores, 'cores', (v) => Number(v) === want.cores],
        [want.section_mm2, 'section_mm2', (v) => Number(v) === want.section_mm2],
        [want.colors, 'color', (v) => want.colors!.includes(v.toLowerCase())],
    ];
    let known = 0;
    let missing = 0;
    for (const [wanted, key, ok] of checks) {
        if (wanted === undefined || wanted === null) continue;
        const value = have[key];
        if (value === undefined || value === null || value === '') missing++;
        else if (ok(String(value))) known++;
        else return null;
    }
    return missing === 0 && known > 0 ? 'match' : 'partial';
}
