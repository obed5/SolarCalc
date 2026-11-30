# SolarCalc — Modèle de Données (MySQL 8.4)

## 1. Conventions MySQL 8.4

- **Moteur** : `InnoDB` (transactions ACID, intégrité référentielle `FOREIGN KEY`).
- **Encodage** : `utf8mb4` / `utf8mb4_unicode_ci`.
- **Clés primaires** : `BIGINT UNSIGNED AUTO_INCREMENT` + `uuid` (`CHAR(36)`, unique) sur les entités exposables/exportables.
- **Précision numérique** : jamais `FLOAT`/`DOUBLE` pour les grandeurs financières ou électriques critiques — utilisation de `DECIMAL(14,4)` (grandeurs techniques), `DECIMAL(16,2)` (montants USD/CDF), `DECIMAL(12,4)` (taux de change).
- **Traçabilité & Versionnage** :
  - Chaque calcul sauvegardé crée une ligne immuable dans `calculation_runs` avec `version_number`, `engine_version`, `norm_profile_snapshot`, `inputs_json`, `units_json`, `assumptions_json`, `missing_data_json`, `warnings_json`, `errors_json`, `outputs_json`, `status` (`valid` | `valid_with_warnings` | `invalid` | `incomplete`).
  - Les schémas et plans conservent un historique complet dans `diagram_versions`.
  - Soft deletes (`deleted_at`) sur les entités métier majeures (`clients`, `projects`, `buildings`, `equipment_items`, `quotations`) pour préserver l'auditabilité.

---

## 2. Diagramme Entité-Relation (ERD)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ USERS : employs
    ORGANIZATIONS ||--o{ CLIENTS : owns
    ORGANIZATIONS ||--o{ PROJECTS : owns
    ORGANIZATIONS ||--o{ NORM_PROFILES : configures
    ORGANIZATIONS ||--o{ EQUIPMENT_ITEMS : manages
    ORGANIZATIONS ||--o{ EXCHANGE_RATES : sets
    ORGANIZATIONS ||--o{ ACTIVITY_LOGS : audits

    CLIENTS ||--o{ PROJECTS : commissions
    NORM_PROFILES ||--o{ PROJECTS : governs
    PROJECTS ||--o{ BUILDINGS : contains
    PROJECTS ||--o{ QUOTATIONS : prices
    PROJECTS ||--o{ REPORTS : generates

    BUILDINGS ||--o{ APPLIANCES : defines
    BUILDINGS ||--o{ CALCULATION_RUNS : versions
    BUILDINGS ||--o{ ELECTRICAL_BOARDS : contains
    BUILDINGS ||--o{ ELECTRICAL_CIRCUITS : contains
    BUILDINGS ||--o{ DIAGRAMS : designs

    ELECTRICAL_BOARDS ||--o{ ELECTRICAL_CIRCUITS : feeds
    DIAGRAMS ||--o{ DIAGRAM_VERSIONS : snapshots

    QUOTATIONS ||--o{ QUOTATION_ITEMS : details
    EQUIPMENT_ITEMS ||--o{ QUOTATION_ITEMS : references
```

---

## 3. Catalogue Détaillé des Tables

### 3.1 Administration, Organisations & Authentification
- **`organizations`** : `id`, `uuid`, `name`, `slug` (unique), `legal_name`, `tax_id`, `country_code`, `default_currency` (`USD`|`CDF`), `default_norm_profile_id`, `address`, `phone`, `email`, `logo_path`, `settings_json`, `is_active`, `timestamps`.
- **`users`** : `id`, `organization_id` (FK), `name`, `email` (unique), `password`, `job_title`, `phone`, `locale`, `is_active`, `last_login_at`, `email_verified_at`, `remember_token`, `timestamps`, `softDeletes`.
- **Tables RBAC (`spatie/laravel-permission`)** : `roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions`.
- **`norm_profiles`** : `id`, `organization_id` (nullable = profil système global), `code`, `name`, `country_code`, `standard_reference` (ex: `IEC 60364 / IEC 62548`), `nominal_voltage_mono_v`, `nominal_voltage_tri_v`, `frequency_hz`, `max_vdrop_dc_pct`, `max_vdrop_ac_lighting_pct`, `max_vdrop_ac_other_pct`, `default_ambient_temp_c`, `default_min_temp_c`, `default_max_temp_c`, `earth_touch_voltage_limit_v`, `rules_json`, `is_system`, `is_active`, `timestamps`.
- **`exchange_rates`** : `id`, `organization_id` (FK), `base_currency` (`USD`), `quote_currency` (`CDF`), `rate` (`DECIMAL(14,4)`), `effective_date`, `source_note`, `created_by`, `timestamps`. Index `(organization_id, base_currency, quote_currency, effective_date)`.
- **`activity_logs`** : `id`, `organization_id`, `user_id`, `action`, `subject_type`, `subject_id`, `description`, `properties_json`, `ip_address`, `user_agent`, `created_at`. Index `(organization_id, created_at)`, `(subject_type, subject_id)`.
- **`backup_records`** : `id`, `organization_id` (nullable = full system), `initiated_by`, `disk`, `file_path`, `file_size_bytes`, `sha256_checksum`, `status` (`pending`|`completed`|`failed`), `notes`, `created_at`, `completed_at`.

### 3.2 Clients, Projets & Bâtiments
- **`clients`** : `id`, `uuid`, `organization_id` (FK), `type` (`individual`|`company`|`institution`), `name`, `contact_name`, `email`, `phone`, `tax_id`, `address`, `city`, `country`, `notes`, `created_by`, `timestamps`, `softDeletes`. Index `(organization_id, name)`.
- **`projects`** : `id`, `uuid`, `organization_id` (FK), `client_id` (FK), `norm_profile_id` (FK), `reference` (unique per org), `name`, `description`, `status` (`draft`|`in_study`|`quoted`|`approved`|`archived`), `country`, `city`, `address`, `latitude` (`DECIMAL(10,7)`), `longitude` (`DECIMAL(10,7)`), `altitude_m` (`DECIMAL(8,2)`), `site_hsp_annual` (`DECIMAL(6,3)`), `site_hsp_monthly_json` (12 valeurs), `site_temp_min_c` (`DECIMAL(5,2)`), `site_temp_max_c` (`DECIMAL(5,2)`), `solar_data_source` (string obligatoire si HSP renseigné), `is_demo` (`BOOLEAN`), `assigned_engineer_id` (FK users), `created_by`, `timestamps`, `softDeletes`.
- **`buildings`** : `id`, `uuid`, `project_id` (FK), `code`, `name`, `usage_type` (`residential`|`commercial`|`industrial`|`healthcare`|`agricultural`|`other`), `system_type` (`off_grid`|`hybrid`|`on_grid`|`backup`), `phase_type` (`single_phase`|`three_phase`), `nominal_voltage_v` (`DECIMAL(7,2)`), `frequency_hz` (`TINYINT UNSIGNED`), `earthing_system` (`TT`|`TN-S`|`TN-C-S`|`IT`), `roof_area_m2` (`DECIMAL(10,2)`), `roof_azimuth_deg` (`DECIMAL(6,2)`), `roof_tilt_deg` (`DECIMAL(5,2)`), `shading_loss_pct` (`DECIMAL(5,2)`), `notes`, `timestamps`, `softDeletes`.

### 3.3 Catalogue Équipements
- **`equipment_items`** :
  - `id`, `uuid`, `organization_id` (nullable = catalogue global partagé), `category` (`pv_panel`|`battery`|`inverter`|`mppt_controller`|`cable`|`protection`|`accessory`), `manufacturer`, `model`, `sku`, `description`, `datasheet_reference`, `datasheet_url`, `datasheet_file_path`, `source_name`, `verified_at`, `is_demo` (`BOOLEAN`), `is_active` (`BOOLEAN`), `unit_price_usd` (`DECIMAL(14,2)`), `unit_label` (ex: `pièce`, `mètre`, `lot`), `specs_json` (`JSON` validé selon la catégorie), `created_by`, `timestamps`, `softDeletes`.
  - Index `(organization_id, category, is_active)`, `(manufacturer, model)`.

### 3.4 Bilan Énergétique & Moteur de Calcul Versionné
- **`appliances`** :
  - `id`, `building_id` (FK), `name`, `category`, `load_type` (`AC`|`DC`), `rated_power_w` (`DECIMAL(12,2)`), `power_factor` (`DECIMAL(4,3)`), `startup_factor` (`DECIMAL(5,2)`), `quantity` (`INT UNSIGNED`), `daily_hours` (`DECIMAL(5,2)`), `utilization_factor` (`DECIMAL(4,3)`), `simultaneity_factor` (`DECIMAL(4,3)`), `priority` (`critical`|`normal`|`deferrable`), `hourly_profile_json` (24 poids normalisés ou créneaux 0..23), `notes`, `timestamps`.
- **`calculation_runs`** *(Table cœur de traçabilité — immuable)* :
  - `id`, `uuid`, `organization_id` (FK), `project_id` (FK), `building_id` (FK), `module_type` (`energy_balance`|`pv_sizing`|`battery_sizing`|`inverter_sizing`|`compatibility`|`hourly_simulation`|`electrical_calc`), `version_number` (`INT UNSIGNED`), `is_current` (`BOOLEAN`), `engine_version` (`VARCHAR(32)`), `norm_profile_id` (FK nullable), `norm_profile_snapshot_json`, `status` (`valid`|`valid_with_warnings`|`invalid`|`incomplete`), `inputs_json`, `units_json`, `assumptions_json`, `missing_data_json`, `warnings_json`, `errors_json`, `outputs_json`, `summary_metrics_json`, `parent_run_ids_json` (références aux calculs amont utilisés), `created_by` (FK users), `created_at`.
  - Index `(building_id, module_type, is_current)`, `(building_id, module_type, version_number)` UNIQUE.
  - Contrainte `CHECK` sur `version_number >= 1`.

### 3.5 Conception Électrique & Calculs de Circuits
- **`electrical_boards`** : `id`, `building_id` (FK), `parent_board_id` (FK nullable), `code` (`TGBT`, `TD-RDC`), `name`, `supply_type` (`AC_MONO`|`AC_TRI`|`DC`), `nominal_voltage_v`, `upstream_icc_ka` (`DECIMAL(8,3)`), `earthing_resistance_ohm` (`DECIMAL(8,3)`), `notes`, `timestamps`.
- **`electrical_circuits`** : `id`, `building_id` (FK), `board_id` (FK), `code` (`C1`, `PV-S1`), `name`, `circuit_type` (`lighting`|`socket`|`motor`|`hvac`|`pv_dc`|`battery_dc`|`inverter_ac`|`feeder`|`control`), `phase_assignment` (`L1`|`L2`|`L3`|`L1L2L3`|`DC`), `voltage_v`, `power_w`, `power_factor`, `length_m`, `conductor_material` (`Cu`|`Al`), `insulation_type` (`PVC`|`XLPE`), `installation_method` (`B1`|`B2`|`C`|`E`|`D`), `ambient_temp_c`, `grouping_circuits_count`, `cable_equipment_id` (FK nullable), `protection_equipment_id` (FK nullable), `calculated_section_mm2`, `calculated_current_a`, `calculated_vdrop_pct`, `calculated_icc_ka`, `last_calculation_run_id` (FK nullable), `timestamps`.
- **`diagrams`** : `id`, `uuid`, `organization_id` (FK), `project_id` (FK), `building_id` (FK), `title`, `diagram_type` (`single_line`|`multi_line`|`pv_schematic`|`control_circuit`|`architectural_plan`), `standard_code` (`IEC`), `current_version_number`, `created_by`, `timestamps`, `softDeletes`.
- **`diagram_versions`** : `id`, `diagram_id` (FK), `version_number` (`INT UNSIGNED`), `schema_version` (`VARCHAR(16)`), `document_json` (`LONGTEXT` / `JSON`), `netlist_json` (`JSON`), `bom_extract_json` (`JSON`), `svg_preview_path`, `change_note`, `created_by`, `created_at`. Index UNIQUE `(diagram_id, version_number)`.

### 3.6 Devis & Rapports
- **`quotations`** : `id`, `uuid`, `organization_id` (FK), `project_id` (FK), `client_id` (FK), `reference` (unique per org), `version_number`, `title`, `status` (`draft`|`sent`|`approved`|`rejected`|`expired`), `display_currency` (`USD`|`CDF`), `exchange_rate_usd_cdf` (`DECIMAL(14,4)`), `exchange_rate_date`, `labor_cost_usd` (`DECIMAL(16,2)`), `transport_cost_usd` (`DECIMAL(16,2)`), `margin_pct` (`DECIMAL(6,2)`), `discount_pct` (`DECIMAL(6,2)`), `tax_pct` (`DECIMAL(6,2)`), `subtotal_equipment_usd`, `total_ht_usd`, `tax_amount_usd`, `total_ttc_usd`, `total_ttc_cdf`, `valid_until`, `notes`, `terms_text`, `created_by`, `timestamps`, `softDeletes`.
- **`quotation_items`** : `id`, `quotation_id` (FK), `building_id` (FK nullable), `equipment_item_id` (FK nullable), `category` (`equipment`|`labor`|`transport`|`civil`|`service`|`other`), `description`, `unit`, `quantity` (`DECIMAL(12,3)`), `unit_price_usd` (`DECIMAL(14,2)`), `margin_pct` (`DECIMAL(6,2)` nullable), `line_total_usd` (`DECIMAL(16,2)`), `sort_order`, `timestamps`.
- **`reports`** : `id`, `uuid`, `organization_id` (FK), `project_id` (FK), `building_id` (FK nullable), `quotation_id` (FK nullable), `report_type` (`full_study`|`energy_audit`|`electrical_note`|`quotation_only`), `included_sections_json`, `source_run_ids_json`, `file_path`, `file_size_bytes`, `engine_version`, `generated_by`, `created_at`.

---

## 4. Indexation & Performances MySQL

- Tous les filtres multi-tenant commencent par `organization_id` dans les index composites.
- Aucune requête N+1 : chargement anticipé (`with(...)`) obligatoire sur `Project -> Buildings -> CurrentCalculationRuns`.
- Les séries horaires annuelles (8 760 points) sont stockées sous forme de tableaux numériques compacts dans `outputs_json` (environ 150–250 Ko par simulation annuelle, compressibles ou paginées côté UI par mois/semaine/jour).
