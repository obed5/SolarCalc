import type { EquipmentItem } from '@/types';

export type LowVoltageModule = 'video_surveillance' | 'access_control' | 'intrusion_alarm' | 'intercom' | 'fire_detection';
export type SecurityModule = Exclude<LowVoltageModule, 'video_surveillance'>;
export type CatalogRow = Pick<EquipmentItem, 'id' | 'category' | 'manufacturer' | 'model' | 'unit_price_usd' | 'unit_label' | 'specs_json'>;

export type CameraRow = {
    name: string;
    quantity: string;
    bitrate_mbps: string;
    hours_per_day: string;
    power_w: string;
    avg_cable_m: string;
    max_cable_m: string;
    equipment_item_id: string;
};

export type DeviceRow = {
    name: string;
    quantity: string;
    points: string;
    standby_ma: string;
    alarm_ma: string;
    avg_cable_m: string;
    equipment_item_id: string;
};

/** Débits usuels à 20-25 images/s : ordre de grandeur, à remplacer par le réglage réel de la caméra. */
export const BITRATE_PRESETS = [
    { label: '2 Mpx H.265', mbps: '2' },
    { label: '2 Mpx H.264', mbps: '4' },
    { label: '4 Mpx H.265', mbps: '4' },
    { label: '4 Mpx H.264', mbps: '8' },
    { label: '8 Mpx H.265', mbps: '8' },
    { label: '8 Mpx H.264', mbps: '16' },
];

export const newCamera = (name = ''): CameraRow => ({
    name,
    quantity: '1',
    bitrate_mbps: '4',
    hours_per_day: '24',
    power_w: '',
    avg_cable_m: '30',
    max_cable_m: '',
    equipment_item_id: '',
});

/** standby « 0 » : contact ou bouton passif, sans alimentation. */
export const newDevice = (name = '', points = '0', standby = '', quantity = '0'): DeviceRow => ({
    name,
    quantity,
    points,
    standby_ma: standby,
    alarm_ma: standby,
    avg_cable_m: '20',
    equipment_item_id: '',
});

interface SecurityDefaults {
    devices: DeviceRow[];
    supply_voltage_v: string;
    standby_hours: string;
    alarm_minutes: string;
}

export const SECURITY_DEFAULTS: Record<SecurityModule, SecurityDefaults> = {
    access_control: {
        devices: accessDevices(1, false),
        supply_voltage_v: '12',
        standby_hours: '4',
        alarm_minutes: '0',
    },
    intrusion_alarm: {
        devices: [
            newDevice('Détecteur de mouvement', '1'),
            newDevice('Contact d’ouverture', '1', '0'),
            newDevice('Clavier'),
            newDevice('Sirène intérieure'),
            newDevice('Sirène extérieure'),
        ],
        supply_voltage_v: '12',
        standby_hours: '12',
        alarm_minutes: '15',
    },
    intercom: {
        devices: [newDevice('Platine de rue', '1'), newDevice('Poste intérieur', '1'), newDevice('Gâche électrique')],
        supply_voltage_v: '12',
        standby_hours: '0',
        alarm_minutes: '0',
    },
    fire_detection: {
        devices: [
            newDevice('Détecteur de fumée', '1'),
            newDevice('Détecteur de chaleur', '1'),
            newDevice('Déclencheur manuel', '1'),
            newDevice('Sirène incendie'),
        ],
        supply_voltage_v: '24',
        standby_hours: '24',
        alarm_minutes: '30',
    },
};

/** Matériel d'un contrôle d'accès à partir du nombre de portes ; la serrure compte pour une porte. */
export function accessDevices(doors: number, readerOnExit: boolean): DeviceRow[] {
    const n = String(Math.max(0, Math.floor(doors) || 0));
    const rows = [
        newDevice('Lecteur de badge', '0', '', String(Number(n) * (readerOnExit ? 2 : 1))),
        newDevice('Serrure électrique', '1', '', n),
        newDevice('Contact de porte', '0', '0', n),
        newDevice('Déclencheur d’ouverture d’urgence', '0', '0', n),
    ];
    return readerOnExit ? rows : [...rows, newDevice('Bouton de sortie', '0', '0', n)];
}

/** Valeur d'une fiche en texte de formulaire ; vide si elle n'est pas renseignée. */
export function specText(item: CatalogRow | undefined, key: string): string {
    const raw = item?.specs_json?.[key];
    if (raw === null || raw === undefined || raw === '') return '';
    const n = Number(raw);
    return n >= 0 ? String(n) : '';
}

/**
 * Reprend les valeurs de l'article choisi. Un champ facultatif absent de la fiche est vidé, pour ne pas
 * garder la valeur du modèle précédent ; un champ obligatoire (`required`) garde alors sa valeur.
 */
export function applySheet<T extends object>(
    row: T,
    item: CatalogRow | undefined,
    map: Partial<Record<keyof T & string, string>>,
    required: string[] = [],
): T {
    if (!item) return row;
    const next = { ...row } as Record<string, unknown>;
    for (const [field, spec] of Object.entries(map) as Array<[string, string]>) {
        const value = specText(item, spec);
        if (value !== '' || !required.includes(field)) next[field] = value;
    }
    return next as T;
}

/** Entrées d'un calcul enregistré → champs de formulaire (null devient vide). */
export function toFields<T>(value: unknown): T {
    if (value === null || value === undefined) return '' as T;
    if (Array.isArray(value)) return value.map((v) => toFields(v)) as T;
    if (typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toFields(v)])) as T;
    }
    return (typeof value === 'number' ? String(value) : value) as T;
}
