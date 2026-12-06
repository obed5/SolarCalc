# SolarCalc — Conception Base de Données MySQL 8.4 (`DATABASE-DESIGN.md`)

> Date : 2026-12-06  
> SGBD : **MySQL 8.4** (`InnoDB`, `utf8mb4_unicode_ci`) — migrations incrémentales et réversibles uniquement (aucune migration existante modifiée).

---

## 1. Schéma existant préservé (21 tables)

Les tables existantes (`organizations`, `users`, `norm_profiles`, `exchange_rates`, `activity_logs`, `backup_records`, `clients`, `projects`, `buildings`, `equipment_items`, `appliances`, `calculation_runs`, `electrical_boards`, `electrical_circuits`, `diagrams`, `diagram_versions`, `quotations`, `quotation_items`, `reports`, tables Fortify/Spatie) sont intégralement conservées.

---

## 2. Nouvelles migrations v2.0 (additives & réversibles)

### Migration `2026_12_06_100000_evolve_solarcalc_v2_schema.php`

1. **`projects`** — cycle de vie, duplication & partage :
   - `visibility` `ENUM('organization', 'private', 'shared') DEFAULT 'organization'`
   - `archived_at` `TIMESTAMP NULL`
   - `archived_by` `FK -> users(id) nullOnDelete`
   - `duplicated_from_project_id` `FK -> projects(id) nullOnDelete`
   - Index : `(organization_id, visibility)`, `(organization_id, archived_at)`

2. **`project_members`** *(nouvelle table — partage fin de projets privés/partagés)* :
   - `id`, `project_id` (`FK cascade`), `user_id` (`FK cascade`), `role` `ENUM('owner','editor','viewer')`, `created_at`, `updated_at`
   - `UNIQUE(project_id, user_id)`

3. **`project_variants`** *(nouvelle table — variantes de dimensionnement comparables)* :
   - `id`, `uuid`, `organization_id` (`FK cascade`), `project_id` (`FK cascade`), `building_id` (`FK nullable cascade`), `name`, `code`, `description` (nullable), `is_baseline` (boolean), `parameters_json` (JSON), `snapshot_metrics_json` (JSON — KPIs PV, batterie, régulateur, onduleur, simulation, coût estimé), `source_run_ids_json` (JSON), `created_by` (`FK nullOnDelete`), `timestamps`
   - `UNIQUE(project_id, code)`, `IDX(organization_id, project_id)`

4. **`appliances`** — complétude électrotechnique Module B :
   - `voltage_v` `DECIMAL(8,2) NULL` (tension d'alimentation nominale)
   - `nominal_current_a` `DECIMAL(10,3) NULL` (courant nominal si connu)
   - `usage_days_per_week` `TINYINT UNSIGNED DEFAULT 7` (1 à 7 jours/semaine)

5. **`norm_profiles`** — versionnement et domaine d'application :
   - `edition_version` `VARCHAR(40) DEFAULT '2024'`
   - `applicability_scope` `TEXT NULL` (domaine d'application : BT résidentiel/tertiaire, PV IEC 62548…)
   - `limits_notes` `TEXT NULL` (limites explicites de la norme)

6. **`calculation_runs`** — support du module `charge_controller` & formules documentées :
   - Étendre `module_type` en `VARCHAR(40)` (remplace l'enum rigide pour permettre `charge_controller`, `inverter_sizing`, `standalone_electrical`, futurs modules sans DDL bloquant).
   - Ajouter `formulas_json` `JSON NULL` (liste des formules, conditions de validité et limites utilisées lors de l'exécution).

7. **`diagrams`** — support des 10 familles de schémas + indexation :
   - Étendre `diagram_type` en `VARCHAR(40)` (accepte `pv_schematic`, `dc_schematic`, `ac_single_phase`, `ac_three_phase`, `panel_board`, `distribution`, `control_circuit`, `protection`, `earthing`, `single_line`, `multi_line`, `architectural_plan`).
   - Index manquant `IDX(project_id)` sur `diagrams`, `IDX(building_id)` sur `reports`, `IDX(organization_id)` sur `backup_records`.

---

## 3. Règles d'intégrité et d'isolation

- Toutes les entités racines (`clients`, `projects`, `equipment_items`, `quotations`, `reports`, `project_variants`) portent `organization_id`.
- Les calculs (`calculation_runs`) et versions de schémas (`diagram_versions`) restent **strictement immuables (append-only)** afin de garantir l'auditabilité complète des études.
- L'archivage d'un projet utilise `archived_at` + `status = 'archived'` sans destruction de données ; la restauration remet `archived_at = NULL` et rétablit le statut antérieur (`in_study`).
