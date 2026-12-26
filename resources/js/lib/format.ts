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

export const EQUIPMENT_SPEC_LABELS: Record<string, string> = {
    power_wp: 'Puissance crête STC (Wc)',
    voc_v: 'Tension circuit ouvert Voc (V)',
    vmpp_v: 'Tension MPP Vmpp (V)',
    isc_a: 'Courant court-circuit Isc (A)',
    impp_a: 'Courant MPP Impp (A)',
    temp_coeff_voc_pct: 'Coeff. thermique Voc (%/°C)',
    temp_coeff_vmpp_pct: 'Coeff. thermique Vmpp (%/°C)',
    noct_c: 'Température NOCT (°C)',
    area_m2: 'Surface unitaire (m²)',
    weight_kg: 'Masse unitaire (kg)',
    max_series_fuse_a: 'Fusible série max (A)',
    chemistry: 'Technologie / Chimie',
    nominal_voltage_v: 'Tension nominale (V)',
    capacity_ah: 'Capacité nominale (Ah)',
    usable_dod_pct: 'Profondeur décharge DoD (%)',
    max_dod_pct: 'Profondeur de décharge max DoD (%)',
    round_trip_efficiency_pct: 'Rendement aller-retour (%)',
    max_charge_current_a: 'Courant charge max BMS (A)',
    max_discharge_current_a: 'Courant décharge max BMS (A)',
    cycle_life: 'Durée de vie (cycles)',
    rated_power_w: 'Puissance continue AC (W)',
    surge_power_w: 'Puissance crête démarrage (W)',
    phase_type: 'Phase (single_phase / three_phase)',
    max_pv_power_w: 'Puissance PV max (W)',
    max_dc_voltage_v: 'Tension DC max entrée (V)',
    mppt_min_v: 'Tension MPPT min (V)',
    mppt_max_v: 'Tension MPPT max (V)',
    mppt_max_current_a: 'Courant utile max / MPPT (A)',
    mppt_max_isc_a: 'Courant Isc max / MPPT (A)',
    mppt_trackers: 'Nombre de trackers MPPT',
    battery_voltage_v: 'Tension parc batterie (V)',
    efficiency_pct: 'Rendement nominal (%)',
    controller_type: 'Technologie (MPPT / PWM)',
    max_charge_a: 'Courant charge nominal (A)',
    system_voltages_v: 'Tensions batterie compatibles (ex. 12/24/48)',
    section_mm2: 'Section conducteur (mm²)',
    material: 'Conducteur (Cu / Al)',
    insulation: 'Isolant (PVC / XLPE)',
    rating_a: 'Calibre nominal In (A)',
    curve: 'Courbe / Classe (B/C/D/gPV)',
    breaking_capacity_ka: 'Pouvoir de coupure (kA)',
    // Champs complémentaires des fiches fournisseurs (catalogue Auto Lubumbashi)
    inverter_type: 'Type (hybrid / off_grid / on_grid)',
    rated_power_va: 'Puissance apparente nominale (VA)',
    surge_power_va: 'Puissance crête (VA)',
    surge_duration_s: 'Durée de la crête (s)',
    max_ac_apparent_power_va: 'Puissance apparente AC max (VA)',
    startup_voltage_v: 'Tension de démarrage (V)',
    strings_per_mppt: 'Chaînes par MPPT',
    efficiency_min_pct: 'Rendement minimal annoncé (%)',
    euro_efficiency_pct: 'Rendement européen (%)',
    ac_output_voltage: 'Tension de sortie AC',
    waveform: 'Forme d’onde',
    cell_efficiency_pct: 'Rendement cellule (%)',
    cells: 'Cellules',
    dimensions_mm: 'Dimensions (mm)',
    max_system_voltage_v: 'Tension système max (V)',
    power_tolerance: 'Tolérance de puissance',
    snow_load_pa: 'Charge neige (Pa)',
    wind_load_pa: 'Charge vent (Pa)',
    warranty: 'Garantie',
    energy_kwh: 'Énergie nominale (kWh)',
    cycle_life_dod_pct: 'DoD de la durée de vie annoncée (%)',
    bms: 'BMS',
    peak_current_30s_a: 'Courant de crête 30 s (A)',
    max_parallel_modules: 'Modules en parallèle (max)',
    ip_rating: 'Indice de protection',
    device_type: 'Type d’appareil',
    current_type: 'Courant (AC / DC)',
    poles: 'Pôles',
    voltage_v: 'Tension assignée (V)',
    residual_current_ma: 'Sensibilité différentielle (mA)',
    spd_type: 'Type de parafoudre',
    imax_ka: 'Courant de décharge max Imax (kA)',
    standard: 'Norme',
    cores: 'Nombre de conducteurs',
    conductor: 'Âme (rigide / souple)',
    voltage_rating_v: 'Tension assignée U (V)',
    u0_v: 'Tension assignée U0 (V)',
    color: 'Couleur',
    roll_length_m: 'Longueur du rouleau (m)',
    pack_quantity: 'Quantité par lot',
    cable_section_mm2: 'Section de câble (mm²)',
    hole_mm: 'Diamètre du trou (mm)',
    module_frame_mm: 'Épaisseur de cadre module (mm)',
};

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
