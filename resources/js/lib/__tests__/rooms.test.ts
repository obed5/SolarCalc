import { describe, expect, it } from 'vitest';
import type { CatalogRow } from '../lowVoltage';
import { categoriesFor, changeRoom, compatibility, newRoom, proposal, type RoomRule } from '../rooms';

const rules: Record<string, RoomRule> = {
    living: { label: 'Salon / séjour', sockets: 5, m2_per_socket: 4, sockets_large: 7, large_from_m2: 28, data_outlets: 2, lights: 1 },
    bedroom: { label: 'Chambre', sockets: 3, m2_per_socket: null, sockets_large: null, large_from_m2: null, data_outlets: 1, lights: 1 },
    professional: { label: 'Bureau, magasin, classe…', sockets: null, m2_per_socket: null, sockets_large: null, large_from_m2: null, data_outlets: null, lights: null },
};

describe('pièces', () => {
    it('propose les prises du salon selon la surface', () => {
        expect(proposal(rules.living, 12).sockets).toBe('5');
        expect(proposal(rules.living, 25).sockets).toBe('7');
        expect(proposal(rules.living, 40).sockets).toBe('7');
    });

    it('laisse vide un local professionnel', () => {
        expect(proposal(rules.professional, 60)).toEqual({ sockets: '', lights: '', switches: '', data_outlets: '' });
    });

    it('suit le type et la surface sans écraser une saisie', () => {
        const room = { ...newRoom('living', rules.living, '25'), lights: '4' };
        const next = changeRoom(room, { type: 'bedroom' }, rules);
        expect(next).toMatchObject({ name: 'Chambre', sockets: '3', data_outlets: '1', lights: '4' });
    });

    it('associe chaque ligne aux bonnes catégories', () => {
        expect(categoriesFor('breaker_1pn_c_20')).toEqual(['protection']);
        expect(categoriesFor('cable_3g_2_5')).toEqual(['cable']);
        expect(categoriesFor('socket')).toEqual(['accessory']);
    });

    it('ne propose que les articles compatibles', () => {
        const item = (specs_json: Record<string, unknown>) => ({ specs_json }) as unknown as CatalogRow;
        const c20 = { device: 'breaker' as const, poles: ['1'], rating_a: 20, curve: 'C' };
        const mcb = { device_type: 'disjoncteur modulaire', poles: '1', rating_a: 20, curve: 'C', current_type: 'AC' };
        expect(compatibility(c20, item(mcb))).toBe('match');
        expect(compatibility(c20, item({ ...mcb, rating_a: 32 }))).toBeNull();
        expect(compatibility(c20, item({ ...mcb, device_type: 'disjoncteur modulaire DC', current_type: 'DC' }))).toBeNull();
        expect(compatibility(c20, item({ ...mcb, device_type: 'disjoncteur différentiel (RCBO)' }))).toBeNull();
        expect(compatibility(c20, item({ ...mcb, curve: undefined }))).toBe('partial');
        const earth = { cores: 1, section_mm2: 2.5, colors: ['vert/jaune'] };
        expect(compatibility(earth, item({ cores: 1, section_mm2: 2.5, color: 'vert/jaune' }))).toBe('match');
        expect(compatibility(earth, item({ cores: 1, section_mm2: 2.5, color: 'bleu' }))).toBeNull();
        expect(compatibility([], item({}))).toBe('partial');
    });
});
