import { describe, expect, it } from 'vitest';
import { batteryDefaults, batteryHints, changeBatterySheet } from '../batterySheet';

const A = { max_dod_pct: 90, efficiency_pct: 96 };
const B = { max_dod_pct: 60 };

describe('valeurs proposées depuis la fiche batterie (lib/batterySheet.ts)', () => {
    it('reprend la fiche et suppose seulement ce qui manque', () => {
        expect(batteryDefaults(A)).toEqual({ dod_pct: '90', round_trip_efficiency_pct: '96' });
        expect(batteryDefaults(B)).toEqual({ dod_pct: '60', round_trip_efficiency_pct: '94' });
        expect(batteryDefaults(undefined)).toEqual({ dod_pct: '80', round_trip_efficiency_pct: '94' });
        expect(batteryDefaults({ round_trip_efficiency_pct: 92.5, efficiency_pct: 96 }).round_trip_efficiency_pct).toBe('92.5');
    });

    it('reste dans les bornes acceptées par le calcul et le dit', () => {
        expect(batteryDefaults({ max_dod_pct: 100 }).dod_pct).toBe('95');
        expect(batteryHints({ max_dod_pct: 100 }).dod_pct).toBe('Fiche : 100 %, limité à 95 %');
        expect(batteryHints(B).round_trip_efficiency_pct).toContain('valeur supposée');
    });

    it('suit la batterie choisie sans toucher une valeur saisie', () => {
        expect(changeBatterySheet(batteryDefaults(A), A, B)).toEqual(batteryDefaults(B));
        expect(changeBatterySheet({ dod_pct: '70', round_trip_efficiency_pct: '96' }, A, B)).toEqual({ dod_pct: '70', round_trip_efficiency_pct: '94' });
    });
});
