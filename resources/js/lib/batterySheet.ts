/** Valeurs de la fiche batterie proposées dans l'étude détaillée. */
type Specs = Record<string, unknown> | null | undefined;

export interface BatteryDefaults {
    dod_pct: string;
    round_trip_efficiency_pct: string;
}

/** Bornes acceptées par le calcul batteries (SolarStudyController::runBattery). */
const DOD_MIN = 20;
const DOD_MAX = 95;

/** Utilisées seulement si la fiche n'indique rien. */
const ASSUMED: BatteryDefaults = { dod_pct: '80', round_trip_efficiency_pct: '94' };

const percent = (value: unknown): number | null => {
    const n = Number(value);
    return n > 0 && n <= 100 ? n : null;
};
const shown = (n: number) => String(n).replace('.', ',');

/** Mêmes clés que EquipmentItem::batteryEfficiencyPct. */
const sheetEfficiency = (specs: Specs) => percent(specs?.round_trip_efficiency_pct ?? specs?.efficiency_pct);
const sheetDod = (specs: Specs) => percent(specs?.max_dod_pct);

export function batteryDefaults(specs: Specs): BatteryDefaults {
    const dod = sheetDod(specs);
    const efficiency = sheetEfficiency(specs);
    return {
        dod_pct: dod === null ? ASSUMED.dod_pct : String(Math.min(DOD_MAX, Math.max(DOD_MIN, dod))),
        round_trip_efficiency_pct: efficiency === null ? ASSUMED.round_trip_efficiency_pct : String(efficiency),
    };
}

/** Changement de batterie : suit la nouvelle fiche, sans toucher une valeur saisie à la main. */
export function changeBatterySheet<T extends BatteryDefaults>(form: T, from: Specs, to: Specs): T {
    const before = batteryDefaults(from);
    const after = batteryDefaults(to);
    return {
        ...form,
        dod_pct: form.dod_pct === before.dod_pct ? after.dod_pct : form.dod_pct,
        round_trip_efficiency_pct:
            form.round_trip_efficiency_pct === before.round_trip_efficiency_pct ? after.round_trip_efficiency_pct : form.round_trip_efficiency_pct,
    };
}

export function batteryHints(specs: Specs): BatteryDefaults {
    const hint = (n: number | null) => (n === null ? 'Non indiqué sur la fiche : valeur supposée' : `Fiche : ${shown(n)} %`);
    const dod = sheetDod(specs);
    return {
        dod_pct: hint(dod) + (dod !== null && dod > DOD_MAX ? `, limité à ${DOD_MAX} %` : ''),
        round_trip_efficiency_pct: hint(sheetEfficiency(specs)),
    };
}
