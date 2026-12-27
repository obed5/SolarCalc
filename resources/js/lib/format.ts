import type { EquipmentItem, ProjectActivity } from '@/types';
import equipmentSpecLabels from './equipment-spec-labels.json';
/**
 * Formatage français unifié pour SolarCalc (affichage uniquement : ne modifie jamais les valeurs stockées).
 */

export function formatNumber(value: number | string | null | undefined, maxDecimals = 2, minDecimals = 0): string {
    if (value === null || value === undefined || value === '') return '—';
    const num = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(num)) return '—';
    return new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: minDecimals,
        maximumFractionDigits: maxDecimals,
    }).format(num);
}

export function formatUnit(
    value: number | string | null | undefined,
    unit: string,
    maxDecimals = 2,
    minDecimals = 0
): string {
    const formatted = formatNumber(value, maxDecimals, minDecimals);
    return formatted === '—' ? '—' : `${formatted} ${unit}`;
}

export function formatMoney(amount: number | string | null | undefined, currency: 'USD' | 'CDF' = 'USD'): string {
    if (amount === null || amount === undefined || amount === '') return '—';
    const num = typeof amount === 'number' ? amount : Number(amount);
    if (!Number.isFinite(num)) return '—';
    const decimals = currency === 'CDF' ? 0 : 2;
    return `${formatNumber(num, decimals, decimals)} ${currency}`;
}

export function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

export type SemanticTone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

export const PROJECT_ACTIVITY_LABELS: Record<ProjectActivity, string> = {
    energy: 'Énergie (solaire, électricité)',
    low_voltage: 'Courants faibles (caméras, accès, alarme…)',
    mixed: 'Énergie + courants faibles',
};

export const PROJECT_ACTIVITY_SHORT: Record<ProjectActivity, string> = {
    energy: 'Énergie',
    low_voltage: 'Courants faibles',
    mixed: 'Les deux métiers',
};

/** Catégories du catalogue, par métier (EquipmentItem::CATEGORIES). */
export const EQUIPMENT_CATEGORY_GROUPS: Array<{ label: string; categories: Array<EquipmentItem['category']> }> = [
    { label: 'Énergie et fournitures communes', categories: ['pv_panel', 'battery', 'inverter', 'mppt_controller', 'cable', 'protection', 'accessory'] },
    {
        label: 'Courants faibles',
        categories: [
            'camera', 'video_recorder', 'storage_disk', 'network', 'access_control',
            'intrusion_alarm', 'intercom', 'fire_detection', 'telephony', 'tv_distribution',
        ],
    },
];

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentItem['category'], string> = {
    pv_panel: 'Panneau PV',
    battery: 'Batterie',
    inverter: 'Onduleur',
    mppt_controller: 'Régulateur MPPT / PWM',
    cable: 'Câble',
    protection: 'Protection',
    accessory: 'Accessoire',
    camera: 'Caméra',
    video_recorder: 'Enregistreur vidéo',
    storage_disk: 'Disque dur',
    network: 'Réseau (switch, routeur…)',
    access_control: 'Contrôle d’accès',
    intrusion_alarm: 'Alarme intrusion',
    intercom: 'Interphonie',
    fire_detection: 'Détection incendie',
    telephony: 'Téléphonie',
    tv_distribution: 'Télédistribution',
};

/** Modules de calcul, pour l'historique d'un projet. */
export const MODULE_LABELS: Record<string, string> = {
    energy_balance: 'Bilan énergétique',
    pv_sizing: 'Champ solaire',
    battery_sizing: 'Batteries',
    charge_controller: 'Régulateur',
    compatibility: 'Compatibilité onduleur',
    financial_analysis: 'Rentabilité',
    electrical_calc: 'Calculs électriques',
    room_electrical: 'Électricité par pièce',
    hourly_simulation: 'Simulation horaire',
    video_surveillance: 'Vidéosurveillance',
    access_control: 'Contrôle d’accès',
    intrusion_alarm: 'Alarme intrusion',
    intercom: 'Interphonie',
    fire_detection: 'Détection incendie',
};

export const PROJECT_STATUS_META: Record<string, { label: string; tone: SemanticTone }> = {
    draft: { label: 'Brouillon', tone: 'neutral' },
    in_study: { label: 'En étude', tone: 'info' },
    quoted: { label: 'Devisé', tone: 'accent' },
    approved: { label: 'Approuvé', tone: 'success' },
    archived: { label: 'Archivé', tone: 'neutral' },
};

export const QUOTATION_STATUS_META: Record<string, { label: string; tone: SemanticTone }> = {
    draft: { label: 'Brouillon', tone: 'neutral' },
    sent: { label: 'Envoyé', tone: 'info' },
    approved: { label: 'Validé', tone: 'success' },
    rejected: { label: 'Refusé', tone: 'danger' },
    expired: { label: 'Expiré', tone: 'warning' },
    archived: { label: 'Archivé', tone: 'neutral' },
};

/** Complète « Envoyé le … » ; un statut changé à la main n'indique pas de moyen. */
export const QUOTATION_SENT_VIA_LABELS: Record<string, string> = {
    whatsapp: ' par WhatsApp',
    email: ' par e-mail',
};

export const RUN_STATUS_META: Record<string, { label: string; tone: SemanticTone }> = {
    valid: { label: 'Valide', tone: 'success' },
    valid_with_warnings: { label: 'Valide avec alertes', tone: 'warning' },
    incomplete: { label: 'Données manquantes', tone: 'warning' },
    incomplete_missing_data: { label: 'Données manquantes', tone: 'warning' },
    invalid: { label: 'Erreur critique', tone: 'danger' },
    invalid_engineering_error: { label: 'Erreur critique', tone: 'danger' },
};

export const PRIORITY_META: Record<string, { label: string; tone: SemanticTone }> = {
    critical: { label: 'Critique', tone: 'danger' },
    normal: { label: 'Normale', tone: 'neutral' },
    deferrable: { label: 'Délestable', tone: 'info' },
};

export const SYSTEM_TYPE_LABELS: Record<string, string> = {
    off_grid: 'Autonome (Off-grid)',
    hybrid: 'Hybride (PV + Batteries + Réseau/GE)',
    on_grid: 'Raccordé réseau (On-grid)',
    backup: 'Secours (Backup)',
};

export const PHASE_TYPE_LABELS: Record<string, string> = {
    single_phase: 'Monophasé (1~)',
    three_phase: 'Triphasé (3~)',
};

export const DIAGRAM_TYPE_LABELS: Record<string, string> = {
    pv_schematic: 'Schéma photovoltaïque',
    dc_schematic: 'Schéma électrique DC',
    ac_single_phase: 'Schéma AC monophasé',
    ac_three_phase: 'Schéma AC triphasé',
    panel_board: 'Schéma de tableau électrique',
    distribution: 'Schéma de distribution',
    control_circuit: 'Schéma de commande',
    protection: 'Schéma de protection',
    earthing: 'Schéma de mise à la terre',
    single_line: 'Schéma unifilaire',
    multi_line: 'Schéma multifilaire',
    architectural_plan: 'Plan architectural / Implantation',
};

export const REPORT_TYPE_LABELS: Record<string, string> = {
    full_study: 'Étude complète',
    energy_solar: 'Bilan & Solaire',
    electrical_note: 'Note de calcul électrique',
    quotation: 'Devis commercial',
};

export const QUOTATION_CATEGORY_LABELS: Record<string, string> = {
    equipment: 'Équipement',
    cable: 'Câblage',
    protection: 'Protection',
    accessory: 'Accessoire',
    labor: "Main-d'œuvre",
    transport: 'Transport / Logistique',
    other: 'Autre',
};

export const BACKUP_STATUS_META: Record<string, { label: string; tone: SemanticTone }> = {
    completed: { label: 'Terminée', tone: 'success' },
    pending: { label: 'En cours', tone: 'info' },
    failed: { label: 'Échec', tone: 'danger' },
};

export const APPLIANCE_CATEGORY_LABELS: Record<string, string> = {
    lighting: 'Éclairage',
    cooling: 'Froid / Réfrigération',
    it_office: 'Informatique & Bureau',
    motor: 'Moteur / Pompe',
    hvac: 'Climatisation / HVAC',
    medical: 'Médical',
    kitchen: 'Cuisine',
    process: 'Procédé / Atelier',
    other: 'Autre',
};

/** Libellés partagés avec l'export et l'import Excel du catalogue (EquipmentWorkbook). */
export const EQUIPMENT_SPEC_LABELS: Record<string, string> = equipmentSpecLabels;

export const INVOICE_STATUS_META: Record<string, { label: string; tone: SemanticTone }> = {
    issued: { label: 'Émise', tone: 'info' },
    partially_paid: { label: 'Acompte reçu', tone: 'warning' },
    paid: { label: 'Soldée', tone: 'success' },
    cancelled: { label: 'Annulée', tone: 'neutral' },
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
    cash: 'Espèces',
    mobile_money: 'Mobile Money',
    bank_transfer: 'Virement bancaire',
    cheque: 'Chèque',
    card: 'Carte',
    other: 'Autre',
};

/** Journal : « Calcul pv_sizing v2 (valid) » devient « Calcul Dimensionnement… v2 (Valide) ». */
export function readableActivity(description: string): string {
    return description.replace(/^Calcul (\w+) v(\d+) \((\w+)\)/, (_, module: string, version: string, status: string) => {
        const label = (MODULE_LABELS as Record<string, string>)[module] ?? module;
        return `Calcul « ${label} » v${version} (${(RUN_STATUS_META[status]?.label ?? status).toLowerCase()})`;
    });
}
