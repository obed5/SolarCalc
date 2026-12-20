import React from 'react';
import { EARTHING_SYSTEMS, TERMS } from '@/lib/glossary';

/**
 * Abréviation technique avec sa définition en info-bulle (souligné pointillé, accessible au clavier
 * et aux lecteurs d'écran via <abbr title>).
 */
export function Term({ children, term, earthing }: { children: React.ReactNode; term?: string; earthing?: string }) {
    const description = earthing ? EARTHING_SYSTEMS[earthing]?.description : term ? TERMS[term] : undefined;
    if (!description) {
        return <>{children}</>;
    }

    return (
        <abbr title={description} tabIndex={0} className="cursor-help underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-primary">
            {children}
        </abbr>
    );
}

/** Options <option> des régimes de neutre, avec leur libellé explicite. */
export function EarthingOptions() {
    return (
        <>
            {Object.entries(EARTHING_SYSTEMS).map(([code, entry]) => (
                <option key={code} value={code}>
                    {entry.option}
                </option>
            ))}
        </>
    );
}
