import React, { useEffect, useId } from 'react';
import { Link } from '@inertiajs/react';
import {
    CheckmarkFilled as CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Close as X,
    InformationFilled as Info,
    Misuse as AlertCircle,
    WarningAltFilled as AlertTriangle,
} from '@carbon/icons-react';

/** Indicateur de chargement (remplace Loader2) : arc tournant, figé si reduced-motion. */
function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`${className} animate-spin motion-reduce:animate-none`}>
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
    );
}
import type { Paginated } from '@/types';
import type { SemanticTone } from '@/lib/format';

export function Card({
    children,
    className = '',
    accentTop = false,
}: {
    children: React.ReactNode;
    className?: string;
    accentTop?: boolean;
}) {
    return (
        <div
            className={`rounded border border-border bg-surface ${accentTop ? 'heliotech-top-bar' : ''} ${className}`}
        >
            {children}
        </div>
    );
}

const badgeStyles: Record<string, string> = {
    neutral: 'bg-surface-raised text-text border-border',
    slate: 'bg-surface-raised text-text border-border',
    primary: 'bg-primary-soft text-primary border-primary/25',
    accent: 'bg-accent-soft text-accent border-accent/30',
    amber: 'bg-accent-soft text-accent border-accent/30',
    success: 'bg-success-soft text-success border-success/25',
    emerald: 'bg-success-soft text-success border-success/25',
    warning: 'bg-warning-soft text-warning border-warning/30',
    danger: 'bg-danger-soft text-danger border-danger/25',
    rose: 'bg-danger-soft text-danger border-danger/25',
    info: 'bg-info-soft text-info border-info/25',
    blue: 'bg-info-soft text-info border-info/25',
    violet: 'bg-primary-soft text-primary border-primary/25',
};

export function Badge({
    children,
    tone = 'neutral',
    className = '',
}: {
    children: React.ReactNode;
    tone?: SemanticTone | 'slate' | 'amber' | 'emerald' | 'blue' | 'rose' | 'violet';
    className?: string;
}) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium tracking-wide uppercase ${badgeStyles[tone] ?? badgeStyles.neutral} ${className}`}
        >
            {children}
        </span>
    );
}

export function DemoBadge() {
    return (
        <Badge tone="accent" className="font-mono tracking-wide">
            DÉMO
        </Badge>
    );
}

const buttonVariants: Record<string, string> = {
    primary: 'bg-primary text-primary-contrast border border-primary hover:bg-primary-hover',
    accent: 'bg-accent text-accent-contrast border border-accent hover:opacity-90',
    secondary: 'bg-surface text-text border border-border-strong hover:bg-surface-raised',
    danger: 'bg-danger text-danger-contrast border border-danger hover:opacity-90',
    ghost: 'bg-transparent text-muted border border-transparent hover:bg-surface-raised hover:text-text',
};

export function Button({
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled,
    children,
    className = '',
    ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: keyof typeof buttonVariants;
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
}) {
    const sizes = {
        sm: 'min-h-[34px] px-2.5 py-1.5 text-xs',
        md: 'min-h-[38px] px-3.5 py-2 text-sm',
        lg: 'min-h-[44px] px-4 py-2.5 text-sm',
    };

    return (
        <button
            {...props}
            disabled={disabled || loading}
            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded font-bold transition disabled:cursor-not-allowed disabled:opacity-55 ${buttonVariants[variant]} ${sizes[size]} ${className}`}
        >
            {loading && <Spinner />}
            {children}
        </button>
    );
}

export function InputField({
    label,
    error,
    hint,
    unit,
    id,
    className = '',
    ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    error?: string;
    hint?: string;
    unit?: string;
}) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const descId = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

    return (
        <div className={className}>
            <label htmlFor={fieldId} className="mb-1 block text-xs font-medium text-text">
                {label}
                {props.required && (
                    <span className="ml-0.5 text-danger" aria-hidden="true">
                        *
                    </span>
                )}
            </label>
            <div className="relative">
                <input
                    {...props}
                    id={fieldId}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={descId}
                    className={`block min-h-[38px] w-full rounded border bg-surface px-3 py-2 text-sm text-text transition placeholder:text-muted/70 disabled:bg-surface-raised disabled:text-muted ${
                        unit ? 'pr-14' : ''
                    } ${error ? 'border-danger bg-danger-soft/20' : 'border-border-strong focus:border-primary'}`}
                />
                {unit && (
                    <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center border-l border-border bg-surface-raised px-2.5 font-mono text-xs text-muted">
                        {unit}
                    </span>
                )}
            </div>
            {hint && !error && (
                <p id={`${fieldId}-hint`} className="mt-1 text-xs text-muted">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${fieldId}-error`} role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

export function TextareaField({
    label,
    error,
    hint,
    id,
    className = '',
    ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    label: string;
    error?: string;
    hint?: string;
}) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const descId = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

    return (
        <div className={className}>
            <label htmlFor={fieldId} className="mb-1 block text-xs font-medium text-text">
                {label}
                {props.required && (
                    <span className="ml-0.5 text-danger" aria-hidden="true">
                        *
                    </span>
                )}
            </label>
            <textarea
                {...props}
                id={fieldId}
                aria-invalid={error ? true : undefined}
                aria-describedby={descId}
                className={`block w-full rounded border bg-surface px-3 py-2 text-sm text-text transition placeholder:text-muted/70 disabled:bg-surface-raised disabled:text-muted ${
                    error ? 'border-danger bg-danger-soft/20' : 'border-border-strong focus:border-primary'
                }`}
            />
            {hint && !error && (
                <p id={`${fieldId}-hint`} className="mt-1 text-xs text-muted">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${fieldId}-error`} role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

export function SelectField({
    label,
    error,
    hint,
    id,
    children,
    className = '',
    ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
    label: string;
    error?: string;
    hint?: string;
}) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const descId = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

    return (
        <div className={className}>
            <label htmlFor={fieldId} className="mb-1 block text-xs font-medium text-text">
                {label}
                {props.required && (
                    <span className="ml-0.5 text-danger" aria-hidden="true">
                        *
                    </span>
                )}
            </label>
            <select
                {...props}
                id={fieldId}
                aria-invalid={error ? true : undefined}
                aria-describedby={descId}
                className={`block min-h-[38px] w-full rounded border bg-surface px-3 py-2 text-sm text-text transition disabled:bg-surface-raised disabled:text-muted ${
                    error ? 'border-danger bg-danger-soft/20' : 'border-border-strong focus:border-primary'
                }`}
            >
                {children}
            </select>
            {hint && !error && (
                <p id={`${fieldId}-hint`} className="mt-1 text-xs text-muted">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${fieldId}-error`} role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

export function CheckboxField({
    label,
    hint,
    error,
    id,
    className = '',
    ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    hint?: string;
    error?: string;
}) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;

    return (
        <div className={className}>
            <label htmlFor={fieldId} className="flex cursor-pointer items-start gap-2.5 text-sm text-text">
                <input
                    {...props}
                    id={fieldId}
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-border-strong accent-primary"
                />
                <span>
                    <span className="font-medium">{label}</span>
                    {hint && <span className="block text-xs text-muted">{hint}</span>}
                </span>
            </label>
            {error && (
                <p role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

export function Modal({
    open,
    onClose,
    title,
    subtitle,
    maxWidth = 'max-w-2xl',
    children,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    maxWidth?: string;
    children: React.ReactNode;
}) {
    const titleId = useId();

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-sidebar/65 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className={`relative w-full ${maxWidth} heliotech-top-bar border border-border bg-surface shadow-overlay`}>
                <div className="flex items-start justify-between border-b border-border px-6 py-4">
                    <div>
                        <h3 id={titleId} className="font-heading text-base font-bold text-text">
                            {title}
                        </h3>
                        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fermer la fenêtre"
                        className="rounded p-1.5 text-muted transition hover:bg-surface-raised hover:text-text"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
                <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
            </div>
        </div>
    );
}

export function ConfirmDialog({
    open,
    onClose,
    onConfirm,
    title,
    message,
    confirmLabel = 'Confirmer',
    cancelLabel = 'Annuler',
    tone = 'danger',
    loading = false,
}: {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'danger' | 'warning' | 'primary';
    loading?: boolean;
}) {
    return (
        <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
            <p className="text-sm text-text">{message}</p>
            <div className="mt-6 flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
                    {cancelLabel}
                </Button>
                <Button
                    type="button"
                    variant={tone === 'danger' ? 'danger' : tone === 'warning' ? 'accent' : 'primary'}
                    loading={loading}
                    onClick={onConfirm}
                >
                    {confirmLabel}
                </Button>
            </div>
        </Modal>
    );
}

const kpiMarkStyles: Record<SemanticTone, string> = {
    neutral: 'bg-border-strong',
    primary: 'bg-primary',
    accent: 'bg-accent',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    info: 'bg-info',
};

/** Chiffre clé « Planche Vive » : libellé mono, chiffre Chivo extra-gras, repère carré de tonalité. */
export function KpiCard({
    label,
    value,
    unit,
    sublabel,
    tone = 'primary',
    icon: Icon,
    href,
    className = '',
}: {
    label: string;
    value: React.ReactNode;
    unit?: string;
    sublabel?: string;
    tone?: SemanticTone;
    icon?: React.ComponentType<{ className?: string }>;
    /** Liste détaillée derrière le chiffre : toute la carte devient un lien. */
    href?: string;
    className?: string;
}) {
    const content = (
        <>
            <div className="flex items-start justify-between gap-2">
                <span className="mono-label flex items-center gap-1.5">
                    <span aria-hidden="true" className={`inline-block h-2 w-2 ${kpiMarkStyles[tone]}`} />
                    {label}
                </span>
                {Icon && <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />}
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-1.5 font-heading text-3xl leading-none font-extrabold tracking-tight text-text tabular-nums">
                <span>{value}</span>
                {unit && <span className="font-mono text-xs font-medium tracking-normal text-muted">{unit}</span>}
            </div>
            {sublabel && <div className="mt-1.5 text-xs text-muted">{sublabel}</div>}
        </>
    );
    const box = `border border-border bg-surface p-4 ${className}`;

    return href ? (
        <Link href={href} className={`block transition hover:border-primary hover:bg-surface-raised ${box}`}>
            {content}
        </Link>
    ) : (
        <div className={box}>{content}</div>
    );
}

export interface TabDefinition {
    key: string;
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    badge?: React.ReactNode;
}

export function Tabs({
    tabs,
    activeKey,
    onChange,
    className = '',
}: {
    tabs: TabDefinition[];
    activeKey: string;
    onChange: (key: string) => void;
    className?: string;
}) {
    return (
        <div
            role="tablist"
            className={`flex flex-wrap gap-1 border-b border-border ${className}`}
        >
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = tab.key === activeKey;
                return (
                    <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onChange(tab.key)}
                        className={`-mb-px inline-flex min-h-[40px] cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2 text-sm font-medium transition ${
                            active
                                ? 'border-primary font-bold text-text'
                                : 'border-transparent text-muted hover:border-border-strong hover:text-text'
                        }`}
                    >
                        {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
                        <span>{tab.label}</span>
                        {tab.badge}
                    </button>
                );
            })}
        </div>
    );
}

export function Pagination<T>({ paginated }: { paginated: Paginated<T> }) {
    if (!paginated || paginated.last_page <= 1) return null;

    const prevLink = paginated.links[0];
    const nextLink = paginated.links[paginated.links.length - 1];
    const pageLinks = paginated.links.slice(1, -1);

    return (
        <nav
            aria-label="Pagination"
            className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted sm:flex-row"
        >
            <div className="tabular-nums">
                Page <strong className="text-text">{paginated.current_page}</strong> sur{' '}
                <strong className="text-text">{paginated.last_page}</strong> —{' '}
                <strong className="text-text">{paginated.total}</strong> élément(s)
            </div>
            <div className="flex flex-wrap items-center gap-1">
                {prevLink?.url ? (
                    <Link
                        href={prevLink.url}
                        preserveScroll
                        className="inline-flex min-h-[34px] items-center gap-1 rounded border border-border-strong bg-surface px-2.5 py-1 text-text hover:bg-surface-raised"
                    >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Précédent
                    </Link>
                ) : (
                    <span className="inline-flex min-h-[34px] items-center gap-1 rounded border border-border bg-surface-raised px-2.5 py-1 text-muted opacity-60">
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Précédent
                    </span>
                )}

                {pageLinks.map((link, idx) =>
                    link.url ? (
                        <Link
                            key={`${link.label}-${idx}`}
                            href={link.url}
                            preserveScroll
                            aria-current={link.active ? 'page' : undefined}
                            className={`inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border px-2 font-mono text-xs tabular-nums ${
                                link.active
                                    ? 'border-primary bg-primary font-semibold text-primary-contrast'
                                    : 'border-border-strong bg-surface text-text hover:bg-surface-raised'
                            }`}
                        >
                            {link.label}
                        </Link>
                    ) : (
                        <span
                            key={`ellipsis-${idx}`}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center px-1 text-muted"
                        >
                            {link.label}
                        </span>
                    )
                )}

                {nextLink?.url ? (
                    <Link
                        href={nextLink.url}
                        preserveScroll
                        className="inline-flex min-h-[34px] items-center gap-1 rounded border border-border-strong bg-surface px-2.5 py-1 text-text hover:bg-surface-raised"
                    >
                        Suivant
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                ) : (
                    <span className="inline-flex min-h-[34px] items-center gap-1 rounded border border-border bg-surface-raised px-2.5 py-1 text-muted opacity-60">
                        Suivant
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                )}
            </div>
        </nav>
    );
}

export function EmptyState({
    icon: Icon,
    title,
    description,
    action,
    className = '',
}: {
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    description: string;
    action?: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={`flex flex-col items-center justify-center rounded border border-dashed border-border-strong bg-surface p-8 text-center ${className}`}
        >
            <div className="flex h-11 w-11 items-center justify-center rounded bg-surface-raised text-muted">
                <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 font-heading text-sm font-semibold text-text">{title}</h3>
            <p className="mt-1 max-w-md text-xs text-muted">{description}</p>
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

const alertStyles: Record<'success' | 'warning' | 'danger' | 'info', { box: string; icon: React.ComponentType<{ className?: string }> }> = {
    success: { box: 'border-success/30 border-l-success bg-success-soft text-text', icon: CheckCircle2 },
    warning: { box: 'border-warning/30 border-l-warning bg-warning-soft text-text', icon: AlertTriangle },
    danger: { box: 'border-danger/30 border-l-danger bg-danger-soft text-text', icon: AlertCircle },
    info: { box: 'border-info/30 border-l-info bg-info-soft text-text', icon: Info },
};

export function AlertBanner({
    tone = 'info',
    title,
    children,
    className = '',
}: {
    tone?: 'success' | 'warning' | 'danger' | 'info';
    title?: string;
    children: React.ReactNode;
    className?: string;
}) {
    const cfg = alertStyles[tone];
    const Icon = cfg.icon;

    return (
        <div
            role={tone === 'danger' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 border border-l-3 px-4 py-3 text-xs ${cfg.box} ${className}`}
        >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
                {title && <div className="font-semibold">{title}</div>}
                <div className={title ? 'mt-0.5' : ''}>{children}</div>
            </div>
        </div>
    );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
    return <div aria-hidden="true" className={`animate-pulse rounded bg-surface-raised ${className}`} />;
}
