import { formatMoney } from '@/lib/format';

export interface Progress {
    stages: string[];
    done: number;
    next: string;
    amount_usd: number | null;
}

/** Étapes franchies d'une affaire et prochaine action attendue. */
export function ProjectProgress({ progress }: { progress: Progress }) {
    const { stages, done, next, amount_usd } = progress;

    return (
        <span className="mt-2 block">
            <span className="flex gap-0.5" aria-hidden="true">
                {stages.map((stage, index) => (
                    <span key={stage} className={`h-1.5 flex-1 ${index < done ? 'bg-primary' : 'bg-border'}`} />
                ))}
            </span>
            <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                <span className="text-text">
                    {next}
                    {amount_usd !== null && ` : ${formatMoney(amount_usd)}`}
                </span>
                <span className="text-muted">{done === 0 ? 'Pas encore étudié' : `${stages[done - 1]} · ${done}/${stages.length}`}</span>
            </span>
        </span>
    );
}
