import { describe, expect, it } from 'vitest';
import { mailtoUrl, quotationMessage, whatsappNumber, whatsappUrl } from '../quotationMessage';

const quotation = {
    reference: 'DEV-1',
    title: 'Kit & pose',
    display_currency: 'USD' as const,
    total_ttc_usd: 1200,
    total_ttc_cdf: 3420000,
    valid_until: '2027-01-19',
    client: { name: 'Hôtel Test', contact_name: null },
    organization: { name: 'Bureau', phone: null },
};

describe('envoi du devis (lib/quotationMessage.ts)', () => {
    it('met les numéros au format WhatsApp selon le pays du client', () => {
        for (const phone of ['0991 234 567', '991234567', '+243 991-234-567', '00243991234567', '243991234567']) {
            expect(whatsappNumber(phone, 'RD Congo')).toBe('243991234567');
        }
        expect(whatsappNumber('0977123456', 'Zambie')).toBe('260977123456');
        expect(whatsappNumber('06 612 34 56', 'Congo')).toBe('242066123456');
        // Numéro étranger complet : l'indicatif du client n'est pas ajouté
        expect(whatsappNumber('+32 470 12 34 56', 'RD Congo')).toBe('32470123456');
        expect(whatsappNumber('0991234567', 'Belgique')).toBeNull();
        expect(whatsappNumber('123', 'RD Congo')).toBeNull();
        expect(whatsappNumber('', 'RD Congo')).toBeNull();
    });

    it('rédige le premier envoi et la relance, puis protège les caractères spéciaux', () => {
        const first = quotationMessage(quotation, false);
        expect(first).toContain('Bonjour Hôtel Test,');
        expect(first).toContain('ci-joint notre devis DEV-1 : Kit & pose.');
        expect(first).toMatch(/1[\s\u202f\u00a0]200,00 USD/);
        expect(first).toContain('19/01/2027');
        expect(quotationMessage(quotation, true)).not.toContain('ci-joint');
        expect(quotationMessage({ ...quotation, display_currency: 'CDF' }, false)).toContain('CDF');

        expect(new URL(whatsappUrl('243991234567', first)).searchParams.get('text')).toBe(first);
        expect(mailtoUrl('a@b.cd', 'Devis & pose', 'x\ny')).toBe('mailto:a%40b.cd?subject=Devis%20%26%20pose&body=x%0D%0Ay');
    });
});
