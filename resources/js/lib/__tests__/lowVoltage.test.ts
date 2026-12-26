import { describe, expect, it } from 'vitest';
import { EQUIPMENT_CATEGORY_GROUPS, EQUIPMENT_CATEGORY_LABELS, EQUIPMENT_SPEC_LABELS } from '@/lib/format';
import { accessDevices, applySheet, newCamera, toFields, type CatalogRow } from '@/lib/lowVoltage';

const item = (specs: Record<string, unknown>) => ({ id: 1, category: 'camera', specs_json: specs }) as unknown as CatalogRow;

describe('courants faibles', () => {
    it('reprend la fiche et vide un champ facultatif absent', () => {
        const row = { ...newCamera('Parking'), power_w: '9', bitrate_mbps: '4' };
        const map = { power_w: 'consumption_w', bitrate_mbps: 'video_bitrate_mbps' };
        expect(applySheet(row, item({ consumption_w: 6 }), map, ['bitrate_mbps'])).toMatchObject({ power_w: '6', bitrate_mbps: '4' });
        expect(applySheet(row, item({ consumption_w: null }), map, ['bitrate_mbps'])).toMatchObject({ power_w: '', bitrate_mbps: '4' });
        expect(applySheet(row, item({ consumption_w: 0 }), map).power_w).toBe('0');
        expect(applySheet(row, undefined, map)).toBe(row);
    });

    it('compte le matériel par porte', () => {
        const quantity = (rows: ReturnType<typeof accessDevices>) => Object.fromEntries(rows.map((r) => [r.name, r.quantity]));
        expect(quantity(accessDevices(3, false))).toMatchObject({ 'Lecteur de badge': '3', 'Serrure électrique': '3', 'Bouton de sortie': '3' });
        expect(quantity(accessDevices(3, true))).toMatchObject({ 'Lecteur de badge': '6', 'Serrure électrique': '3' });
        expect(quantity(accessDevices(3, true))).not.toHaveProperty('Bouton de sortie');
        expect(quantity(accessDevices(NaN, false))['Lecteur de badge']).toBe('0');
    });

    it('convertit un calcul enregistré en champs', () => {
        expect(toFields({ a: null, b: 4, c: true, d: [{ e: 0 }] })).toEqual({ a: '', b: '4', c: true, d: [{ e: '0' }] });
    });

    it('nomme chaque catégorie et garde des libellés de fiche uniques', () => {
        expect(EQUIPMENT_CATEGORY_GROUPS.flatMap((g) => g.categories).sort()).toEqual(Object.keys(EQUIPMENT_CATEGORY_LABELS).sort());
        const labels = Object.values(EQUIPMENT_SPEC_LABELS).map((l) => l.toLowerCase());
        expect(new Set(labels).size).toBe(labels.length);
    });
});
