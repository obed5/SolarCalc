import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, formatNumber, formatUnit, DIAGRAM_TYPE_LABELS } from '../format';

describe('French engineering formatters (lib/format.ts)', () => {
    it('formats numbers, units, currencies and dates without mutating numeric values', () => {
        expect(formatNumber(12500.5, 2)).toMatch(/12[\s\u202f\u00a0]500,5/);
        expect(formatUnit(4.85, 'h/j', 2)).toBe('4,85 h/j');
        expect(formatMoney(1850.5, 'USD')).toMatch(/1[\s\u202f\u00a0]850,50 USD/);
        expect(formatMoney(5273925, 'CDF')).toMatch(/5[\s\u202f\u00a0]273[\s\u202f\u00a0]925 CDF/);
        expect(formatDate('2026-12-06T12:00:00Z')).toBe('06/12/2026');
        expect(formatNumber(null)).toBe('—');
    });

    it('provides French labels for all 12 diagram modes', () => {
        expect(Object.keys(DIAGRAM_TYPE_LABELS).length).toBe(12);
        expect(DIAGRAM_TYPE_LABELS.earthing).toContain('terre');
        expect(DIAGRAM_TYPE_LABELS.pv_schematic).toContain('photovoltaïque');
    });
});
