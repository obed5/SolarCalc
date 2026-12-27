import React, { useEffect, useMemo, useState } from 'react';
import { Head } from '@inertiajs/react';
import AppLayout from '@/layouts/AppLayout';
import { ROLE_TONES } from '@/components/domain/StandardRefs';
import { PdfActions } from '@/components/ui/PdfActions';
import { AlertBanner, Badge, Card, EmptyState, InputField, SelectField } from '@/components/ui/Primitives';
import { BookOpen } from '@/components/ui/icons';
import { routeUrl } from '@/lib/ziggy';
import type { StandardRef } from '@/types';

interface Standard {
    id: string;
    code: string;
    edition: string;
    title: string;
    domain: string;
    domain_label: string;
    publisher: string;
    summary: string;
    points: string[];
    url: string;
    used_by: Array<{ calculation: string; role: StandardRef['role']; role_label: string; use: string }>;
}

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function StandardsIndex({
    standards,
    calculations,
    domains,
    checkedOn,
}: {
    standards: Standard[];
    calculations: Array<{ label: string; standards: StandardRef[] }>;
    domains: Record<string, string>;
    checkedOn: string;
}) {
    const [query, setQuery] = useState('');
    const [domain, setDomain] = useState('');
    const [target, setTarget] = useState('');

    // Fiche demandée par un lien : /standards#iec-62548-1
    useEffect(() => {
        const open = () => {
            const id = decodeURIComponent(window.location.hash.slice(1));
            if (!id) return;
            setQuery('');
            setDomain('');
            setTarget(id);
            window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
        };
        open();
        window.addEventListener('hashchange', open);
        return () => window.removeEventListener('hashchange', open);
    }, []);

    const visible = useMemo(() => {
        const words = normalize(query).split(/\s+/).filter(Boolean);
        return standards.filter((s) => {
            const text = normalize([s.code, s.title, s.summary, ...s.points, ...s.used_by.map((u) => u.calculation)].join(' '));
            return (!domain || s.domain === domain) && words.every((w) => text.includes(w));
        });
    }, [standards, query, domain]);

    return (
        <AppLayout title="Livre des normes" subtitle={`${standards.length} normes utilisées par les calculs`} actions={<PdfActions url={routeUrl('standards.pdf')} label="Livre PDF" />}>
            <Head title="Livre des normes" />

            <AlertBanner tone="info" title="Résumés, pas textes officiels">
                Les normes sont protégées par le droit d’auteur : ce livre les résume et indique où trouver la source. Le texte officiel et la réglementation locale font foi.
                Éditions contrôlées le {new Date(`${checkedOn}T00:00:00`).toLocaleDateString('fr-FR')}.
            </AlertBanner>

            <Card className="mt-5 p-5">
                <h2 className="font-heading text-sm font-bold text-text">Quelle norme pour quel calcul ?</h2>
                <dl className="mt-3 grid gap-x-8 gap-y-2 text-xs md:grid-cols-2">
                    {calculations.map((c) => (
                        <div key={c.label} className="border-b border-border pb-2">
                            <dt className="font-semibold text-text">{c.label}</dt>
                            <dd className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1">
                                {c.standards.map((s) => (
                                    <a key={s.id} href={`#${s.id}`} className="text-primary underline underline-offset-2" title={`${s.use} (${s.role_label.toLowerCase()})`}>
                                        {s.code}
                                    </a>
                                ))}
                            </dd>
                        </div>
                    ))}
                </dl>
            </Card>

            <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_16rem]">
                <InputField label="Rechercher une norme" type="search" placeholder="Numéro, sujet ou calcul" value={query} onChange={(e) => setQuery(e.target.value)} />
                <SelectField label="Domaine" value={domain} onChange={(e) => setDomain(e.target.value)}>
                    <option value="">Tous les domaines</option>
                    {Object.entries(domains).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SelectField>
            </div>

            <div className="mt-4 space-y-3">
                {visible.length === 0 && <EmptyState icon={BookOpen} title="Aucune norme trouvée" description="Essayez un autre mot ou un autre domaine." />}
                {visible.map((s) => (
                    <section key={s.id} id={s.id} aria-labelledby={`${s.id}-titre`} className={`scroll-mt-24 rounded border bg-surface p-5 ${target === s.id ? 'border-primary' : 'border-border'}`}>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 id={`${s.id}-titre`} className="font-heading text-base font-bold text-text">{s.code}</h2>
                            <span className="text-xs text-muted">{s.publisher} · {s.edition}</span>
                            <Badge>{s.domain_label}</Badge>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-text">{s.title}</p>
                        <p className="mt-1 text-sm text-muted">{s.summary}</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text">
                            {s.points.map((p) => <li key={p}>{p}</li>)}
                        </ul>
                        {s.used_by.length > 0 && (
                            <div className="mt-3 border-t border-border pt-3 text-xs">
                                <h3 className="mb-1 font-semibold text-text">Utilisée dans</h3>
                                <ul className="space-y-1">
                                    {s.used_by.map((u) => (
                                        <li key={u.calculation} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                            <strong className="font-medium text-text">{u.calculation}</strong>
                                            <span className="text-muted">{u.use}</span>
                                            <Badge tone={ROLE_TONES[u.role]}>{u.role_label}</Badge>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs font-semibold text-primary underline underline-offset-2">
                            Voir la source consultée
                        </a>
                    </section>
                ))}
            </div>
        </AppLayout>
    );
}
