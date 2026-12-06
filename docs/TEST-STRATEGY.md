# SolarCalc — Stratégie de Tests et Qualité (`TEST-STRATEGY.md`)

> Date : 2026-12-06

---

## 1. Pyramide de tests cible

| Niveau | Outil | Périmètre vérifié |
|---|---|---|
| **Tests unitaires moteurs PHP** | PHPUnit 12 (`tests/Unit/Engine/`) | Cas de référence calculés indépendamment à la main pour : `UnitConverter`, `EnergyBalanceEngine` (avec jours/semaine, tension/courant, catégories), `PvSizingEngine`, `BatterySizingEngine`, **`ChargeControllerSizingEngine` (MPPT & PWM)**, `SystemCompatibilityEngine`, `ElectricalCalculationEngine` (précision sans arrondi prématuré), **`StandaloneElectricalEngine` (DC, AC 1~, AC 3~, installations)**, `HourlySimulationEngine` (conservation d'énergie 24 h / 8 760 h). |
| **Tests unitaires Frontend & CAO** | Vitest 5 + Testing Library (`resources/js/**/__tests__/`) | `lib/format.ts` (formats FR, devises USD/CDF, dates JJ/MM/AAAA), `electrical-editor/core/engine.ts` & `validation.ts` (10 règles : polarité, tension, courant, protections manquantes, nœuds flottants, doublons, cohérence calculs), `dxfExporter` (avec rotation 90°/180°/270°), `svgExporter`, composants `Primitives` & `IssuePanel` (accessibilité `htmlFor`, `role="dialog"`, `Escape`). |
| **Tests d'intégration & sécurité Backend** | PHPUnit 12 sur MySQL 8.4 (`solarcalc_test`, `tests/Feature/`) | Auth/Fortify, RBAC 5 rôles, isolation multi-tenant stricte, remédiation de toutes les vulnérabilités P0/P1 (rejet SVG XSS, IDOR `default_norm_profile_id`/`equipment_item_id`, `MYSQL_PWD` backups, échappement PDF, throttling, `studies.view`/`diagrams.view`, blocage `viewer` sur `reports.generate`), duplication/archivage/restauration/variantes/visibilité projets, calculateurs autonomes, `PUT quotations/{q}/items/{i}`, exports PDF & Excel/CSV. |
| **Vérification statique & build** | `npx tsc --noEmit`, `npm run build` | Zéro erreur TypeScript, code-splitting vérifié (chunk éditeur allégé grâce au lazy-load `pdfjs-dist`). |
| **Contrôle visuel & responsive** | Navigateur réel / `qa-checklist.md` | Vérification réelle sur `/style-guide`, `/dashboard`, `/calculators`, `/projects`, `/solar`, `/electrical`, `/diagrams` aux largeurs clés (360 px et 1 280 px+), contrastes, clavier, absence de débordement horizontal. |

---

## 2. Règle absolue de vérification

Aucun test, build ou contrôle visuel ne peut être annoncé comme réussi sans avoir été effectivement exécuté et inspecté (code de sortie `0`, nombre exact de tests et d'assertions rapporté).
