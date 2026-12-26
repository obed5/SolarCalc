import React, { useId } from 'react';
import { InputField } from '@/components/ui/Primitives';
import { CITIES, findCity } from '@/lib/citySolar';

/** Pays de la ville si elle fait partie de la liste (sinon null : la saisie libre reste possible). */
export function countryOfCity(city: string): string | null {
    return findCity(city)?.country ?? null;
}

/**
 * Champ Ville avec liste déroulante de suggestions. On peut choisir une ville de la liste ou en saisir
 * une autre librement (localité, quartier, site minier…).
 */
export function CityField(props: Omit<React.ComponentProps<typeof InputField>, 'label' | 'list'> & { label?: string }) {
    const listId = useId();
    const { label = 'Ville', hint, ...rest } = props;
    return (
        <>
            <InputField {...rest} label={label} list={listId} autoComplete="off" hint={hint ?? 'Choisir dans la liste ou saisir une autre localité.'} />
            <datalist id={listId}>
                {CITIES.map((c) => (
                    <option key={c.name} value={c.name} label={c.region === c.country ? c.country : `${c.region} — ${c.country}`} />
                ))}
            </datalist>
        </>
    );
}
