# SolarCalc — Architecture Technique Cible (`TECHNICAL-ARCHITECTURE.md`)

> Date : 2026-12-06  
> Stack conservée (auditée et validée) : **Laravel 13 · PHP 8.3 · React 19 · TypeScript · Inertia 3 · Tailwind CSS 4 · Vite 8 · MySQL 8.4 · Fortify · Spatie Permission · Dompdf · Recharts · Vitest · PHPUnit**

---

## 1. Principes architecturaux

Aucune réécriture de framework n'est justifiée : la stack Laravel 13 + Inertia 3 + React 19 + MySQL 8.4 est saine, moderne et adaptée au déploiement sur serveur PHP/MySQL classique. La refonte renforce la séparation des responsabilités en **8 couches strictes** :

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. Interface Utilisateur (React 19 + TS + Design System --brand-*)      │
│    resources/js/{components,layouts,lib,pages} + /style-guide           │
├─────────────────────────────────────────────────────────────────────────┤
│ 2. Éditeur de Schémas Indépendant (TS pur + SVG + Exporters/Importers)  │
│    resources/js/modules/electrical-editor/{core,symbols,validation,...} │
├─────────────────────────────────────────────────────────────────────────┤
│ 3. Contrôleurs HTTP / Inertia + FormRequests + Policies + RateLimiters  │
│    app/Domains/*/Controllers, Requests, Policies                        │
├─────────────────────────────────────────────────────────────────────────┤
│ 4. Services Métier & Orchestration Transactionnelle                     │
│    app/Domains/*/Services (Project, StudyRunner, Quotation, Report...)  │
├─────────────────────────────────────────────────────────────────────────┤
│ 5. Moteur de Calcul Pur & Scientifique (ZERO Eloquent / HTTP / React)   │
│    app/Engine/{Support,Energy,Solar,Compatibility,Electrical,Simulation}│
├─────────────────────────────────────────────────────────────────────────┤
│ 6. Génération Documentaire (PDF Dompdf + Export Excel SpreadsheetML)    │
│    app/Domains/Reports/Services/{ReportService,SpreadsheetExportService}│
├─────────────────────────────────────────────────────────────────────────┤
│ 7. Authentification, Multi-tenancy, RBAC & Audit                        │
│    Fortify + EnsureOrganizationContext + Spatie Permission + ActivityLog│
├─────────────────────────────────────────────────────────────────────────┤
│ 8. Persistance MySQL 8.4 (InnoDB, JSON, Versionnement immuable)         │
│    calculation_runs, diagram_versions, project_variants, project_members│
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Architecture du Moteur de Calcul (`app/Engine/`)

- **Contrat unifié (`EngineResult`)** : chaque exécution retourne `moduleType`, `status`, `engineVersion`, `inputs`, `units`, `formulas` *(formules LaTeX/texte + conditions de validité + limites)*, `outputs`, `summaryMetrics`, `assumptions`, `missingData`, `warnings`, `errors`.
- **Support transversal** :
  - `UnitConverter` : conversions exactes (W/kW/MW, Wh/kWh/MWh/J, mV/V/kV, mA/A/kA, mm²/m², °C/K, Ω/mΩ/kΩ).
  - `NormProfileData` : inclut `code`, `name`, `version`, `standardReference`, `applicabilityScope`, `limitsNotes` et tous les seuils IEC.
- **Sous-moteurs** :
  - `Energy\EnergyBalanceEngine` : bilan complet + répartition par catégorie + jours/semaine + tension/courant appareil.
  - `Solar\PvSizingEngine`, `Solar\BatterySizingEngine`, **`Solar\ChargeControllerSizingEngine`** *(nouveau : MPPT & PWM)*.
  - `Compatibility\SystemCompatibilityEngine` : strings/MPPT/onduleur/BMS IEC 62548.
  - `Electrical\ElectricalCalculationEngine` (études bâtiment) + **`Electrical\StandaloneElectricalEngine`** *(nouveau : DC, AC 1~, AC 3~, installations spécialisées)*.
  - `Simulation\HourlySimulationEngine` (24 h / 8 760 h conservatif).

---

## 3. Architecture Frontend & Éditeur CAO

- **Design System (`docs/DESIGN.md` + `resources/css/app.css`)** : Tailwind v4 avec `@theme inline`, `--color-*: initial`, variables `--brand-*`, polices locales `@fontsource` (zéro dépendance CDN bloquant), composants atomiques accessibles (`resources/js/components/ui/`), formatage français centralisé (`resources/js/lib/format.ts`), types stricts pour les résultats moteur (`resources/js/types/engine.ts`).
- **Découpage de l'éditeur de schémas (`resources/js/modules/electrical-editor/`)** :
  - `core/types.ts`, `core/engine.ts`, `core/validation.ts` *(nouveau moteur de règles étendu + cross-check études)*
  - `symbols/iecLibrary.ts` (index `Map` O(1), 30+ symboles IEC avec ports PE et contacts puissance/commande)
  - `exporters/{svgExporter,dxfExporter,pngExporter}.ts` (rotation DXF corrigée, export PNG natif canvas)
  - `importers/{dxfImporter,pdfImporter}.ts` (`pdfImporter` chargé dynamiquement `import()` à la demande uniquement)
  - `components/` : `ElectricalEditor.tsx` orchestrateur allégé, `EditorToolbar.tsx`, `SymbolPalette.tsx`, `InspectorPanel.tsx`, `ValidationPanel.tsx` + `React.memo` pour isoler les calques statiques du curseur.

---

## 4. Sécurité, Isolation & Performance

- **Multi-tenancy strict** : toutes les requêtes catalogue/normes/projets scopées à `$resource->organization_id` (et non `$user->organization_id` pour prévenir les bugs `super_admin`) ; projets privés filtrés par `visibility` + `project_members`.
- **Uploads & exports sécurisés** : rejet des `.svg` bruts en fond de plan (raster PNG/JPG/WebP uniquement ; vectoriel via DXF), en-têtes `X-Content-Type-Options: nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`, échappement systématique `e()` dans Dompdf, `Content-Disposition` nettoyé.
- **Backups sécurisés** : `MYSQL_PWD` passé via env `Process` (jamais `--password=` en CLI), écriture directe `--result-file`, `stderr` privé.
- **Rate limiting** : limiteurs nommés (`register`, `heavy-compute`, `exports`, `uploads`, `backups`).
- **Élimination N+1** : eager-loading dans `HandleInertiaRequests`, `QuotationService`, `ReportService`, batch/cache des `CalculationRun` courants.
