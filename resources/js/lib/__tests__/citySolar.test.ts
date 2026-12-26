import { describe, expect, it } from 'vitest';
import { applyCity, changeCity, changeHsp, CITIES, cityProposal, citySummary, worstMonth } from '../citySolar';

const FIELDS = { hsp: 'hsp', monthly: 'months', source: 'source', tempMin: 'tmin', tempMax: 'tmax' } as const;
const empty = { city: '', country: 'RD Congo', hsp: '', months: '' as number[] | '', source: '', tmin: '', tmax: '' };

describe('ensoleillement par ville (lib/citySolar.ts)', () => {
    it('contient des données plausibles et complètes pour chaque ville', () => {
        expect(new Set(CITIES.map((c) => c.name.toLowerCase())).size).toBe(CITIES.length);
        for (const c of CITIES) {
            expect(c.hsp_monthly).toHaveLength(12);
            const mean = c.hsp_monthly.reduce((a, b) => a + b, 0) / 12;
            expect(Math.abs(mean - c.hsp_annual), c.name).toBeLessThan(0.05);
            expect(worstMonth(c).hsp).toBeLessThan(c.hsp_annual);
            expect(Math.min(...c.hsp_monthly)).toBeGreaterThan(3);
            expect(c.temp_min_c === null).toBe(c.temp_max_c === null);
            if (c.country === 'RD Congo') {
                expect(c.latitude > -13.5 && c.latitude < 5.5 && c.longitude > 12 && c.longitude < 31.5, c.name).toBe(true);
            }
        }
    });

    it('arrondit du côté prudent selon l’usage', () => {
        expect(cityProposal('lubumbashi ', 'worst_month')).toMatchObject({ hsp: '5.12', tempMin: '4.5', tempMax: '38.5' });
        expect(cityProposal('Lubumbashi', 'worst_month')?.source).toBe('NASA POWER 2001-2025, Lubumbashi, mois le plus faible (janvier)');
        expect(cityProposal('Lubumbashi', 'annual')?.hsp).toBe('5.71');
        expect(citySummary('Lubumbashi')).toContain('5,71 h/j en moyenne annuelle, 5,12 h/j en janvier');
        expect(cityProposal('Village inconnu', 'annual')).toBeNull();
        expect(cityProposal('Goma', 'annual')).toMatchObject({ tempMin: '', tempMax: '' });
    });

    it('remplit, suit le changement de ville et s’efface pour une ville inconnue', () => {
        const a = changeCity(empty, 'Lubumbashi', FIELDS, 'worst_month');
        expect(a).toMatchObject({ hsp: '5.12', tmin: '4.5' });
        expect(a.months).toHaveLength(12);
        const b = changeCity(a, 'Lusaka', FIELDS, 'worst_month');
        expect(b).toMatchObject({ country: 'Zambie', hsp: '4.86' });
        expect(b.months).not.toEqual(a.months);
        expect(changeCity(b, 'Autre village', FIELDS, 'worst_month')).toMatchObject({ hsp: '', months: '', source: '', tmin: '', country: 'Zambie' });
    });

    it('ne touche jamais une valeur saisie et ne l’attribue pas à la NASA', () => {
        const typed = changeHsp(changeCity(empty, 'Lubumbashi', FIELDS, 'worst_month'), '4.8', FIELDS, 'worst_month');
        expect(typed).toMatchObject({ hsp: '4.8', months: '', source: '' });
        expect(changeCity(typed, 'Kolwezi', FIELDS, 'worst_month')).toMatchObject({ hsp: '4.8', months: '', source: '', tmin: '6.5' });
        expect(applyCity(typed, FIELDS, 'worst_month').hsp).toBe('5.12');
        const own = { ...empty, hsp: '5', source: 'Station météo' };
        expect(changeCity(own, 'Kolwezi', FIELDS, 'worst_month')).toMatchObject({ hsp: '5', source: 'Station météo' });
    });
});
