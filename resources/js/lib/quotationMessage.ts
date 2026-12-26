import { formatDate, formatMoney } from '@/lib/format';

const DIALING_CODES: Record<string, string> = {
    'RD Congo': '243',
    Congo: '242',
    Zambie: '260',
    Angola: '244',
    Rwanda: '250',
    Burundi: '257',
    Ouganda: '256',
    Tanzanie: '255',
};

/**
 * Numéro au format attendu par WhatsApp : chiffres seuls, indicatif compris.
 * Un numéro local (« 099… » ou « 99… ») reçoit l'indicatif du pays du client ; null si le numéro est inexploitable.
 */
export function whatsappNumber(phone: string, country: string): string | null {
    const trimmed = phone.trim();
    let digits = trimmed.replace(/\D/g, '');
    const international = trimmed.startsWith('+') || digits.startsWith('00');
    digits = digits.replace(/^00/, '');

    const code = DIALING_CODES[country];
    if (!international && !(code && digits.startsWith(code) && digits.length > 9)) {
        // Au Congo-Brazzaville, le 0 initial fait partie du numéro international.
        const national = country === 'Congo' ? digits : digits.replace(/^0/, '');
        if (!code || national.length < 8) return null;
        digits = code + national;
    }

    return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export interface QuotationMessageInput {
    reference: string;
    title: string;
    display_currency: 'USD' | 'CDF';
    total_ttc_usd: number;
    total_ttc_cdf: number;
    valid_until: string | null;
    client?: { name: string; contact_name: string | null };
    organization?: { name: string; phone: string | null };
}

export function quotationMessage(q: QuotationMessageInput, followUp: boolean): string {
    const recipient = q.client?.contact_name || q.client?.name;
    const total = q.display_currency === 'CDF' ? formatMoney(q.total_ttc_cdf, 'CDF') : formatMoney(q.total_ttc_usd, 'USD');

    return [
        recipient ? `Bonjour ${recipient},` : 'Bonjour,',
        '',
        followUp
            ? `Je me permets de revenir vers vous au sujet de notre devis ${q.reference} (${q.title}).`
            : `Veuillez trouver ci-joint notre devis ${q.reference} : ${q.title}.`,
        '',
        `Montant total TTC : ${total}`,
        ...(q.valid_until ? [`Valable jusqu'au ${formatDate(q.valid_until)}`] : []),
        '',
        followUp
            ? 'Avez-vous pu en prendre connaissance ? Je reste à votre disposition pour toute question.'
            : 'Je reste à votre disposition pour toute question.',
        '',
        'Cordialement,',
        ...(q.organization ? [q.organization.name] : []),
        ...(q.organization?.phone ? [q.organization.phone] : []),
    ].join('\n');
}

export function whatsappUrl(number: string, message: string): string {
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function gmailUrl(to: string, subject: string, body: string): string {
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function mailtoUrl(to: string, subject: string, body: string): string {
    // Les logiciels de messagerie attendent des fins de ligne CRLF.
    return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
}
