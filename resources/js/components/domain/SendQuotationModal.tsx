import React, { useEffect, useState } from 'react';
import { useForm } from '@inertiajs/react';
import { Chat, Check, Download, Mail, Share } from '@/components/ui/icons';
import { AlertBanner, Button, InputField, Modal, TextareaField } from '@/components/ui/Primitives';
import { pdfUrl } from '@/components/ui/PdfActions';
import { gmailUrl, mailtoUrl, quotationMessage, whatsappNumber, whatsappUrl, type QuotationMessageInput } from '@/lib/quotationMessage';
import { routeUrl } from '@/lib/ziggy';

type Channel = 'whatsapp' | 'email' | 'other';

interface SendableQuotation extends QuotationMessageInput {
    id: number;
    status: string;
    items: { unit_price_usd: number }[];
    client?: { name: string; contact_name: string | null; phone: string | null; email: string | null; country: string };
}

const CHANNELS: { key: Channel; label: string }[] = [
    { key: 'whatsapp', label: 'WhatsApp' },
    { key: 'email', label: 'E-mail' },
    { key: 'other', label: 'Autre (remis en main propre…)' },
];

const linkClass = (enabled: boolean) =>
    `inline-flex min-h-[38px] items-center gap-2 rounded border px-3 py-2 text-xs font-semibold ${
        enabled ? 'border-primary text-primary hover:bg-primary-soft' : 'pointer-events-none border-border text-muted opacity-60'
    }`;

/**
 * Envoi du devis depuis la messagerie de l'utilisateur : l'application prépare le PDF et le message,
 * l'utilisateur envoie puis confirme. Rien n'est noté « envoyé » sans cette confirmation.
 */
export function SendQuotationModal({
    quotation,
    blockingIssues,
    canSaveContact,
    onClose,
    onSent,
}: {
    quotation: SendableQuotation;
    blockingIssues: number;
    canSaveContact: boolean;
    onClose: () => void;
    onSent: () => void;
}) {
    const followUp = quotation.status === 'sent';
    const client = quotation.client;
    const [message, setMessage] = useState(() => quotationMessage(quotation, followUp));
    const [pdfFile, setPdfFile] = useState<File | null>(null);
    const form = useForm<{ via: Channel; phone: string; email: string }>({
        via: client?.email && !client.phone ? 'email' : 'whatsapp',
        phone: client?.phone ?? '',
        email: client?.email ?? '',
    });
    const { via, phone, email } = form.data;

    const pdfPath = routeUrl('quotations.export.pdf', quotation.id);
    const number = whatsappNumber(phone, client?.country ?? '');
    const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
    const subject = `Devis ${quotation.reference} — ${quotation.title}`;

    const warnings = [
        ...(blockingIssues > 0 ? [`${blockingIssues} écart(s) bloquant(s) avec l’étude : vérifiez la section « Cohérence avec l’étude ».`] : []),
        ...(quotation.items.length === 0 ? ['Le devis ne contient aucune ligne.'] : []),
        ...(quotation.items.some((i) => Number(i.unit_price_usd) === 0) ? ['Au moins une ligne est à 0 USD.'] : []),
        ...(quotation.valid_until && quotation.valid_until.slice(0, 10) < new Date().toISOString().slice(0, 10)
            ? ['La date de validité est dépassée : changez-la dans les paramètres du devis.']
            : []),
    ];

    // Le partage de fichier (téléphone surtout) exige un PDF déjà chargé au moment du clic.
    useEffect(() => {
        if (typeof navigator.canShare !== 'function') return;
        const controller = new AbortController();
        fetch(pdfUrl(pdfPath, 'inline'), { signal: controller.signal, credentials: 'same-origin' })
            .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
            .then((blob) => {
                const file = new File([blob], `${quotation.reference}.pdf`, { type: 'application/pdf' });
                if (navigator.canShare({ files: [file] })) setPdfFile(file);
            })
            .catch(() => {
                // Sans partage, le bouton de téléchargement reste disponible.
            });
        return () => controller.abort();
    }, [pdfPath, quotation.reference]);

    const share = () => {
        if (!pdfFile) return;
        navigator.share({ files: [pdfFile], title: subject, text: message }).catch(() => {
            // Partage annulé par l'utilisateur.
        });
    };

    const confirm = () => form.post(routeUrl('quotations.sent', quotation.id), { preserveScroll: true, onSuccess: onSent });

    return (
        <Modal
            open
            onClose={onClose}
            title={followUp ? `Relancer le client — ${quotation.reference}` : `Envoyer le devis ${quotation.reference}`}
            subtitle="Le message part de votre propre WhatsApp ou messagerie, après votre relecture."
        >
            <div className="space-y-5">
                {warnings.length > 0 && (
                    <AlertBanner tone="warning" title="À vérifier avant l’envoi">
                        <ul className="list-disc pl-4">
                            {warnings.map((w) => (
                                <li key={w}>{w}</li>
                            ))}
                        </ul>
                    </AlertBanner>
                )}

                <fieldset>
                    <legend className="mb-2 text-xs font-semibold text-text">Moyen d’envoi</legend>
                    <div className="flex flex-wrap gap-2">
                        {CHANNELS.map((c) => (
                            <label
                                key={c.key}
                                className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded border px-3 py-2 text-xs font-medium text-text ${
                                    via === c.key ? 'border-primary bg-primary-soft' : 'border-border'
                                }`}
                            >
                                <input type="radio" name="via" value={c.key} checked={via === c.key} onChange={() => form.setData('via', c.key)} />
                                {c.label}
                            </label>
                        ))}
                    </div>
                    {form.errors.via && <p className="mt-1 text-xs text-danger">{form.errors.via}</p>}
                </fieldset>

                {via !== 'other' && (
                    <>
                        {via === 'whatsapp' ? (
                            <InputField
                                label="Numéro WhatsApp du client"
                                type="tel"
                                value={phone}
                                onChange={(e) => form.setData('phone', e.target.value)}
                                error={form.errors.phone ?? (phone && !number ? 'Numéro incomplet : ajoutez l’indicatif du pays, ex. +243…' : undefined)}
                                hint={number ? `Sera ouvert avec le +${number}` : undefined}
                            />
                        ) : (
                            <InputField
                                label="E-mail du client"
                                type="email"
                                value={email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                error={form.errors.email}
                            />
                        )}
                        {canSaveContact && !(via === 'whatsapp' ? client?.phone : client?.email) && (
                            <p className="-mt-3 text-xs text-muted">Sera ajouté à la fiche du client, qui n’en a pas encore.</p>
                        )}
                        <TextareaField label="Message" rows={9} value={message} onChange={(e) => setMessage(e.target.value)} />
                    </>
                )}

                <ol className="space-y-4 border-t border-border pt-4 text-xs text-text">
                    <li>
                        <p className="mb-2 font-semibold">1. Récupérez le PDF</p>
                        <div className="flex flex-wrap gap-2">
                            <a href={pdfUrl(pdfPath, 'download')} download className={linkClass(true)}>
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                Télécharger le PDF
                            </a>
                            {pdfFile && via !== 'other' && (
                                <button type="button" onClick={share} className={linkClass(true)}>
                                    <Share className="h-3.5 w-3.5" aria-hidden="true" />
                                    Partager le PDF et le message
                                </button>
                            )}
                        </div>
                    </li>
                    {via === 'whatsapp' && (
                        <li>
                            <p className="mb-2 font-semibold">2. Ouvrez la conversation et joignez le PDF</p>
                            <a
                                href={number ? whatsappUrl(number, message) : undefined}
                                aria-disabled={!number}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={linkClass(number !== null)}
                            >
                                <Chat className="h-3.5 w-3.5" aria-hidden="true" />
                                Ouvrir WhatsApp
                            </a>
                        </li>
                    )}
                    {via === 'email' && (
                        <li>
                            <p className="mb-2 font-semibold">2. Ouvrez votre messagerie et joignez le PDF</p>
                            <div className="flex flex-wrap gap-2">
                                <a
                                    href={emailOk ? gmailUrl(email.trim(), subject, message) : undefined}
                                    aria-disabled={!emailOk}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={linkClass(emailOk)}
                                >
                                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                                    Ouvrir Gmail
                                </a>
                                <a
                                    href={emailOk ? mailtoUrl(email.trim(), subject, message) : undefined}
                                    aria-disabled={!emailOk}
                                    className={linkClass(emailOk)}
                                >
                                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                                    Autre messagerie
                                </a>
                            </div>
                        </li>
                    )}
                    <li>
                        <p className="font-semibold">{via === 'other' ? '2.' : '3.'} Une fois le devis remis au client, confirmez</p>
                        <p className="mt-0.5 text-muted">Le devis passe à « Envoyé » avec la date du jour, qui sert aux relances du tableau de bord.</p>
                    </li>
                </ol>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Fermer sans confirmer
                    </Button>
                    <Button type="button" loading={form.processing} onClick={confirm}>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {followUp ? 'J’ai relancé le client' : 'J’ai envoyé le devis'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
