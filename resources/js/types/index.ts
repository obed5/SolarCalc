export interface OrganizationSummary {
    id: number;
    name: string;
    country_code: string;
    default_currency: 'USD' | 'CDF';
    is_demo: boolean;
}

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    job_title: string | null;
    organization_id: number | null;
    organization: OrganizationSummary | null;
    roles: string[];
    permissions: string[];
}

export interface FlashMessages {
    success?: string | null;
    error?: string | null;
    warning?: string | null;
}

export interface AppConfig {
    name: string;
    engine_version: string;
    demo_mode: boolean;
    disclaimer: string;
}

export interface SharedPageProps {
    auth: {
        user: AuthUser | null;
    };
    flash: FlashMessages;
    app: AppConfig;
    errors: Record<string, string>;
    [key: string]: unknown;
}

export interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: Array<{
        url: string | null;
        label: string;
        active: boolean;
    }>;
}

export interface NormProfile {
    id: number;
    code: string;
    name: string;
    country_code: string;
    edition_version?: string;
    standard_reference: string;
    applicability_scope?: string | null;
    limits_notes?: string | null;
    nominal_voltage_mono_v?: number;
    nominal_voltage_tri_v?: number;
    frequency_hz?: number;
    max_vdrop_dc_pct?: number;
    max_vdrop_ac_lighting_pct?: number;
    max_vdrop_ac_other_pct?: number;
}

export interface Client {
    id: number;
    uuid: string;
    type: 'individual' | 'company' | 'institution';
    name: string;
    contact_name: string | null;
    email: string | null;
    phone: string | null;
    tax_id: string | null;
    address: string | null;
    city: string | null;
    country: string;
    notes: string | null;
    is_demo: boolean;
    projects_count?: number;
    created_at: string;
}

export interface Building {
    id: number;
    uuid: string;
    project_id: number;
    code: string;
    name: string;
    usage_type: 'residential' | 'commercial' | 'industrial' | 'healthcare' | 'agricultural' | 'other';
    system_type: 'off_grid' | 'hybrid' | 'on_grid' | 'backup';
    phase_type: 'single_phase' | 'three_phase';
    nominal_voltage_v: number;
    frequency_hz: number;
    earthing_system: 'TT' | 'TN-S' | 'TN-C-S' | 'IT';
    roof_area_m2: number | null;
    roof_azimuth_deg: number | null;
    roof_tilt_deg: number | null;
    shading_loss_pct: number;
    notes: string | null;
    created_at: string;
    updated_at: string;
}

export interface ProjectVariant {
    id: number;
    uuid: string;
    project_id: number;
    building_id: number | null;
    name: string;
    code: string;
    description: string | null;
    is_baseline: boolean;
    parameters_json: Record<string, unknown>;
    snapshot_metrics_json: Record<string, unknown>;
    source_run_ids_json: Record<string, number> | null;
    created_at: string;
}

/** Énergie, courants faibles ou les deux (Project::ACTIVITIES). */
export type ProjectActivity = 'energy' | 'low_voltage' | 'mixed';

export interface Project {
    id: number;
    uuid: string;
    client_id: number;
    norm_profile_id: number | null;
    reference: string;
    name: string;
    description: string | null;
    status: 'draft' | 'in_study' | 'quoted' | 'approved' | 'archived';
    activity: ProjectActivity;
    visibility?: 'organization' | 'private' | 'shared';
    archived_at?: string | null;
    duplicated_from_project_id?: number | null;
    country: string;
    city: string | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    altitude_m: number | null;
    site_hsp_annual: number | null;
    site_hsp_monthly_json: number[] | null;
    site_temp_min_c: number | null;
    site_temp_max_c: number | null;
    solar_data_source: string | null;
    is_demo: boolean;
    client?: Pick<Client, 'id' | 'name'> & Partial<Client>;
    norm_profile?: NormProfile | null;
    assigned_engineer?: { id: number; name: string; email: string } | null;
    buildings?: Building[];
    variants?: ProjectVariant[];
    buildings_count?: number;
    created_at: string;
    updated_at: string;
}

export interface ActivityLogItem {
    id: number;
    action: string;
    description: string;
    user?: { id: number; name: string } | null;
    created_at: string;
}

export interface EngineIssue {
    code: string;
    severity: 'error' | 'warning' | 'assumption' | 'missing_data';
    message: string;
    context?: Record<string, unknown>;
}

export interface FormulaSpec {
    code: string;
    name: string;
    expression: string;
    variables?: string;
    validity_conditions?: string;
    limits?: string;
    standard_ref?: string;
}

export interface StandardRef {
    id: string;
    code: string;
    edition: string;
    title: string;
    role: 'applied' | 'method' | 'verify';
    role_label: string;
    use: string;
}

export interface CalculationRun {
    id: number;
    uuid?: string;
    module_type: string;
    version_number: number;
    is_current: boolean;
    engine_version: string;
    status: 'valid' | 'valid_with_warnings' | 'invalid' | 'incomplete' | 'incomplete_missing_data' | 'invalid_engineering_error';
    inputs_json: Record<string, unknown>;
    units_json: Record<string, string>;
    formulas_json?: FormulaSpec[] | null;
    standards?: StandardRef[];
    assumptions_json: EngineIssue[];
    missing_data_json: EngineIssue[];
    warnings_json: EngineIssue[];
    errors_json: EngineIssue[];
    outputs_json: Record<string, unknown>;
    summary_metrics_json?: Record<string, unknown>;
    parent_run_ids_json?: Record<string, number | null> | null;
    created_at: string;
}

export interface EquipmentItem {
    id: number;
    uuid: string;
    organization_id: number | null;
    /** Calculé côté serveur : l'utilisateur peut modifier / archiver cet article. */
    can_manage?: boolean;
    /** Calculé côté serveur : données exigées par les calculs ; null pour les autres catégories. */
    readiness?: {
        status: 'blocked' | 'partial' | 'ready' | 'no_pv_input';
        missing_required: string[];
        missing_advised: string[];
    } | null;
    category:
        | 'pv_panel'
        | 'battery'
        | 'inverter'
        | 'mppt_controller'
        | 'cable'
        | 'protection'
        | 'accessory'
        | 'camera'
        | 'video_recorder'
        | 'storage_disk'
        | 'network'
        | 'access_control'
        | 'intrusion_alarm'
        | 'intercom'
        | 'fire_detection'
        | 'telephony'
        | 'tv_distribution';
    manufacturer: string;
    model: string;
    sku: string | null;
    description: string | null;
    datasheet_reference: string;
    datasheet_url: string | null;
    datasheet_file_path: string | null;
    source_name: string;
    is_demo: boolean;
    is_active: boolean;
    unit_price_usd: number | null;
    unit_label: string;
    specs_json: Record<string, unknown>;
}

export interface Appliance {
    id: number;
    building_id: number;
    name: string;
    category: string;
    load_type: 'AC' | 'DC';
    rated_power_w: number;
    voltage_v?: number | null;
    nominal_current_a?: number | null;
    power_factor: number;
    startup_factor: number;
    quantity: number;
    daily_hours: number;
    usage_days_per_week?: number;
    utilization_factor: number;
    simultaneity_factor: number;
    priority: 'critical' | 'normal' | 'deferrable';
    hourly_profile_json: number[] | null;
    notes: string | null;
}

export interface ElectricalCircuit {
    id: number;
    building_id: number;
    code: string;
    name: string;
    circuit_type: string;
    phase_assignment: 'L1' | 'L2' | 'L3' | 'L1L2L3' | 'DC';
    voltage_v: number;
    power_w: number;
    power_factor: number;
    length_m: number;
    conductor_material: 'Cu' | 'Al';
    insulation_type: 'PVC' | 'XLPE';
    installation_method: 'B1' | 'B2' | 'C' | 'E' | 'D';
    ambient_temp_c: number;
    grouping_circuits_count: number;
    calculated_section_mm2: number | null;
    calculated_current_a: number | null;
    calculated_vdrop_pct: number | null;
    calculated_icc_ka: number | null;
}

/** Appareil type de la bibliothèque (valeurs de départ indicatives, modifiables). */
export interface ApplianceTemplate {
    id: number;
    organization_id?: number | null;
    name: string;
    category: string;
    load_type: 'AC' | 'DC';
    rated_power_w: number;
    power_factor: number;
    startup_factor: number;
    daily_hours: number;
    utilization_factor: number;
    period: 'day' | 'night' | 'all';
    priority: 'critical' | 'normal' | 'deferrable';
    notes: string | null;
    is_active?: boolean;
    can_manage?: boolean;
}
