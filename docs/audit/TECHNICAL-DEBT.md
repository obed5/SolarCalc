# SolarCalc — Audit de la Dette Technique et Performance (`TECHNICAL-DEBT.md`)

> Date : 2026-12-06

---

## 1. Dette Backend (Laravel 13 / PHP 8.3 / MySQL 8.4)

### 1.1 Contrôleurs obèses & validations inline dupliquées
- `EnergyStudyController.php:56-71, 84-99` : 15 règles de validation d'appareil dupliquées à l'identique (à extraire dans `ApplianceRequest`).
- `ElectricalStudyController.php:48-67, 81-102` : 14 règles de validation de circuit dupliquées (à extraire dans `ElectricalCircuitRequest`).
- `SolarStudyController.php` (264 lignes), `AdminController.php` (248 lignes), `DiagramController.php` (181 lignes), `QuotationController.php` (168 lignes) mêlent validation inline, hydratation de DTO et orchestration.
- `DiagramService.php:141-151` et `ReportService.php:194-199` dupliquent l'assainissement SVG et l'inlining base64 des fonds de plan.
- `ProjectService.php:77-95` et `QuotationService.php:331-346` dupliquent `generateReference()` sans verrouillage contre les accès concurrents.

### 1.2 Requêtes N+1 & performances DB
- `QuotationService::populateFromProjectStudies` (`:262-328`) : jusqu'à 6 requêtes par bâtiment en boucle.
- `QuotationService::syncFromDiagramBom` (`:168, 192`) : requête `exists()` par ligne BOM/câble en boucle imbriquée.
- `ReportService::generateProjectPdf` (`:45-68, 191-192`) : requêtes `CalculationRun`, `Diagram` et `DiagramVersion` exécutées par bâtiment en boucle.
- `ElectricalStudyController::run` (`:179-190`) : un `UPDATE` par circuit en boucle.
- `HandleInertiaRequests::share` (`:35-43`) : lazy-loading de `$user->organization` sur chaque requête Inertia.
- Index manquants : `diagrams(project_id)`, `reports(building_id)`, `reports(quotation_id)`, `backup_records(organization_id)`.

### 1.3 Transactions, mémoire et constantes magiques
- `AdminController::storeUser` (`:103-113`) et `updateUser` (`:149-160`) ne sont pas enveloppés dans `DB::transaction`.
- `BackupService.php:68` charge tout le dump SQL en RAM via `$process->getOutput()` au lieu d'utiliser `--result-file`.
- Valeurs par défaut dispersées dans les contrôleurs au lieu du moteur/config (`SolarStudyController:104-112,159`, `SimulationController:66-84`, `QuotationController:43`, `QuotationService:58-60`, `DiagramService:228-246`).
- `EngineVersion::REGULATORY_DISCLAIMER` duplique `config/solarcalc.php:8`.

### 1.4 Moteurs de calcul — précision & traçabilité scientifique
- `IecCableTables::temperatureFactor` (`IecCableTables.php:122`) arrondit `kT` à 3 décimales avant son utilisation dans le produit `Iz = Iz0 × kT × kG` (arrondi prématuré).
- `PvSizingEngine.php:110` arrondit `requiredAreaM2` avant la comparaison `$requiredAreaM2 > $input->roofAreaM2`.
- Aucun `UnitConverter` centralisé dans `app/Engine/Support/`.
- `EngineResult` n'expose pas encore les `formulas` (formules documentées, conditions de validité et limites) rendant chaque calcul directement auditable dans l'UI et le PDF.

### 1.5 Code mort & colonnes inutilisées
- `resources/views/welcome.blade.php` (73 Ko, non référencé).
- `tests/Unit/ExampleTest.php` (stub par défaut).
- `ElectricalBoard` (table + modèle sans route ni UI).
- `calculation_runs.module_type = 'inverter_sizing'` (jamais écrit/lu).
- Colonnes jamais renseignées : `users.last_login_at`, `organizations.logo_path`, `equipment_items.verified_at`.
- Permission `organizations.manage` (`RolePermissions.php:43`) jamais contrôlée.

---

## 2. Dette Frontend (React 19 / TypeScript / Vite 8)

### 2.1 Monolithe `ElectricalEditor.tsx` & performances rendu
- **`ElectricalEditor.tsx` : 84 Ko / 1 552 lignes** dans un seul composant.
- `setCursorPt(pt)` (`:351`) re-rend toute l'arborescence (y compris jusqu'à 12 300 primitives DXF SVG) à 60 Hz à chaque mouvement de souris.
- `doc.nodes.map` pendant le drag (`:356`) recalcule `buildNetlistAndValidate` et `extractBom` à chaque pixel déplacé.
- `setDoc` vs `commitDoc` crée des trous dans la pile Undo/Redo (drag, édition propriétés, fond de plan, calques non annulables).
- `getSymbolDefinition` (`iecLibrary.ts:477`) fait un `Array.find` O(n) répété dans les boucles de rendu/netlist au lieu d'une `Map` O(1).
- `dxfExporter.ts:102-122` ignore `node.rotation` lors de l'export AutoCAD R12.

### 2.2 Taille des bundles & dépendances
- `assets/Show-DieGU0An.js` (`ElectricalEditor/Show.tsx`) : **557,8 Ko** car `pdfImporter.ts` est importé statiquement (`ElectricalEditor.tsx:52`), embarquant `pdfjs-dist` même sans import PDF. Un `import('../importers/pdfImporter')` dynamique économise ~470 Ko à l'ouverture de l'éditeur.
- `zod` (`package.json:34`) installé en `dependencies` mais **0 import** dans le projet.
- `axios` (`package.json:18`) classé en `devDependencies` alors qu'il est importé en production (`ElectricalEditor.tsx:30`).
- Fichiers hérités morts : `resources/js/app.js` et `resources/js/bootstrap.js`.
- `--color-brand-*` dans `resources/css/app.css:6-10` inutilisés partout.

### 2.3 Typage TypeScript & duplication
- `CalculationRun.outputs_json` est typé `Record<string, unknown>` (`types/index.ts:169`), entraînant des casts `String(out.foo ?? 0)` sans sécurité de schéma.
- `noUnusedLocals` et `noUnusedParameters` désactivés dans `tsconfig.json:15-16`.
- Formatage de nombres/devises et dictionnaires de badges dupliqués ad-hoc dans chaque page (pas de `resources/js/lib/format.ts`).
- `window.confirm` (6 occurrences) et `window.prompt` (7 occurrences) remplacent de vraies modales accessibles.

---

## 3. Déficit de couverture de tests

- **Backend** : 32 tests PHPUnit (187 assertions). Manquent : Auth/Fortify (login, logout, register, deactivation lockout), Dashboard, `update`/`destroy` Clients/Projets/Bâtiments/Catalogue/Circuits/Appareils/Devis, isolation cross-org sur toutes les routes d'études et `addItem`/`updateOrganization`, `BackupService` en cas d'erreur, nouveaux moteurs (régulateur MPPT/PWM, calculateurs autonomes, conversion d'unités, duplication/archivage/variantes).
- **Frontend** : **1 seul fichier Vitest** (6 tests dans `editorCore.test.ts`). `@testing-library/react` et `jsdom` sont installés mais **0 test de composant UI** n'existe.
