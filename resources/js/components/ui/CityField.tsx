import React, { useId } from 'react';
import { InputField } from '@/components/ui/Primitives';

/** Villes proposées : chefs-lieux et grandes villes de RD Congo, puis grandes villes voisines. */
export const CITIES: Array<{ name: string; region: string; country: string }> = [
    { name: 'Kinshasa', region: 'Kinshasa', country: 'RD Congo' },
    { name: 'Lubumbashi', region: 'Haut-Katanga', country: 'RD Congo' },
    { name: 'Likasi', region: 'Haut-Katanga', country: 'RD Congo' },
    { name: 'Kipushi', region: 'Haut-Katanga', country: 'RD Congo' },
    { name: 'Kasumbalesa', region: 'Haut-Katanga', country: 'RD Congo' },
    { name: 'Kolwezi', region: 'Lualaba', country: 'RD Congo' },
    { name: 'Fungurume', region: 'Lualaba', country: 'RD Congo' },
    { name: 'Kamina', region: 'Haut-Lomami', country: 'RD Congo' },
    { name: 'Kalemie', region: 'Tanganyika', country: 'RD Congo' },
    { name: 'Mbuji-Mayi', region: 'Kasaï-Oriental', country: 'RD Congo' },
    { name: 'Kananga', region: 'Kasaï-Central', country: 'RD Congo' },
    { name: 'Tshikapa', region: 'Kasaï', country: 'RD Congo' },
    { name: 'Kabinda', region: 'Lomami', country: 'RD Congo' },
    { name: 'Mwene-Ditu', region: 'Lomami', country: 'RD Congo' },
    { name: 'Lusambo', region: 'Sankuru', country: 'RD Congo' },
    { name: 'Kisangani', region: 'Tshopo', country: 'RD Congo' },
    { name: 'Bunia', region: 'Ituri', country: 'RD Congo' },
    { name: 'Isiro', region: 'Haut-Uele', country: 'RD Congo' },
    { name: 'Buta', region: 'Bas-Uele', country: 'RD Congo' },
    { name: 'Goma', region: 'Nord-Kivu', country: 'RD Congo' },
    { name: 'Butembo', region: 'Nord-Kivu', country: 'RD Congo' },
    { name: 'Beni', region: 'Nord-Kivu', country: 'RD Congo' },
    { name: 'Bukavu', region: 'Sud-Kivu', country: 'RD Congo' },
    { name: 'Uvira', region: 'Sud-Kivu', country: 'RD Congo' },
    { name: 'Kindu', region: 'Maniema', country: 'RD Congo' },
    { name: 'Matadi', region: 'Kongo-Central', country: 'RD Congo' },
    { name: 'Boma', region: 'Kongo-Central', country: 'RD Congo' },
    { name: 'Kikwit', region: 'Kwilu', country: 'RD Congo' },
    { name: 'Bandundu', region: 'Kwilu', country: 'RD Congo' },
    { name: 'Kenge', region: 'Kwango', country: 'RD Congo' },
    { name: 'Inongo', region: 'Mai-Ndombe', country: 'RD Congo' },
    { name: 'Mbandaka', region: 'Équateur', country: 'RD Congo' },
    { name: 'Gemena', region: 'Sud-Ubangi', country: 'RD Congo' },
    { name: 'Gbadolite', region: 'Nord-Ubangi', country: 'RD Congo' },
    { name: 'Lisala', region: 'Mongala', country: 'RD Congo' },
    { name: 'Boende', region: 'Tshuapa', country: 'RD Congo' },
    { name: 'Brazzaville', region: 'Congo', country: 'Congo' },
    { name: 'Pointe-Noire', region: 'Congo', country: 'Congo' },
    { name: 'Lusaka', region: 'Zambie', country: 'Zambie' },
    { name: 'Ndola', region: 'Zambie', country: 'Zambie' },
    { name: 'Kitwe', region: 'Zambie', country: 'Zambie' },
    { name: 'Kigali', region: 'Rwanda', country: 'Rwanda' },
    { name: 'Bujumbura', region: 'Burundi', country: 'Burundi' },
    { name: 'Luanda', region: 'Angola', country: 'Angola' },
    { name: 'Kampala', region: 'Ouganda', country: 'Ouganda' },
    { name: 'Dar es Salaam', region: 'Tanzanie', country: 'Tanzanie' },
];

/** Pays de la ville si elle fait partie de la liste (sinon null : la saisie libre reste possible). */
export function countryOfCity(city: string): string | null {
    const c = CITIES.find((x) => x.name.toLowerCase() === city.trim().toLowerCase());
    return c ? c.country : null;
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
