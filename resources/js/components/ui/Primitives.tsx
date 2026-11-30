import React from 'react';
import { X } from 'lucide-react';

export function Card({
    children,
    className = '',
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}>
            {children}
        </div>
    );
}

const badgeStyles: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    blue: 'bg-sky-50 text-sky-800 ring-sky-200',
    rose: 'bg-rose-50 text-rose-800 ring-rose-200',
    violet: 'bg-violet-50 text-violet-800 ring-violet-200',
};

export function Badge({
    children,
    tone = 'slate',
    className = '',
}: {
    children: React.ReactNode;
    tone?: keyof typeof badgeStyles;
    className?: string;
}) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badgeStyles[tone] ?? badgeStyles.slate} ${className}`}
        >
            {children}
        </span>
    );
}

export function DemoBadge() {
    return <Badge tone="amber">DÉMO</Badge>;
}

const buttonVariants: Record<string, string> = {
    primary: 'bg-slate-900 text-white hover:bg-slate-800 focus-visible:ring-slate-900',
    accent: 'bg-amber-500 text-slate-950 hover:bg-amber-400 focus-visible:ring-amber-500',
    secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 focus-visible:ring-slate-400',
    danger: 'bg-rose-600 text-white hover:bg-rose-500 focus-visible:ring-rose-600',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
};

export function Button({
    variant = 'primary',
    size = 'md',
    className = '',
    ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: keyof typeof buttonVariants;
    size?: 'sm' | 'md' | 'lg';
}) {
    const sizes = {
        sm: 'px-2.5 py-1.5 text-xs',
        md: 'px-3.5 py-2 text-sm',
        lg: 'px-4 py-2.5 text-sm',
    };

    return (
        <button
            {...props}
            className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariants[variant]} ${sizes[size]} ${className}`}
        />
    );
}

export function InputField({
    label,
    error,
    hint,
    className = '',
    ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    error?: string;
    hint?: string;
}) {
    return (
        <div className={className}>
            <label className="mb-1 block text-xs font-medium text-slate-700">
                {label}
                {props.required && <span className="ml-0.5 text-rose-500">*</span>}
            </label>
            <input
                {...props}
                className={`block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs transition placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    error
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
                }`}
            />
            {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
            {error && <p className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
        </div>
    );
}

export function SelectField({
    label,
    error,
    children,
    className = '',
    ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
    label: string;
    error?: string;
}) {
    return (
        <div className={className}>
            <label className="mb-1 block text-xs font-medium text-slate-700">
                {label}
                {props.required && <span className="ml-0.5 text-rose-500">*</span>}
            </label>
            <select
                {...props}
                className={`block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs transition focus:outline-none focus:ring-2 ${
                    error
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
                }`}
            >
                {children}
            </select>
            {error && <p className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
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
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className={`relative w-full ${maxWidth} rounded-2xl border border-slate-200 bg-white shadow-2xl`}>
                <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
                    <div>
                        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
                        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
            </div>
        </div>
    );
}
