# SolarCalc — Plan d'Implémentation & Décisions (`IMPLEMENTATION-PLAN.md`)

> Date : 2026-12-06

---

## Ordre d'exécution vérifié par phases

1. **Phase 1 — Audit** *(terminée)* : 5 rapports dans `docs/audit/` + synthèse `docs/PROJECT-AUDIT.md`.
2. **Phases 2 & 3 — Architecture & Spécifications** *(terminées)* : `PROJECT-VISION`, `FUNCTIONAL-SPECIFICATION`, `TECHNICAL-ARCHITECTURE`, `DATABASE-DESIGN`, `CALCULATION-ENGINE`, `ELECTRICAL-SCHEMATICS`, `STANDARDS-AND-ASSUMPTIONS`, `TEST-STRATEGY`, `IMPLEMENTATION-PLAN`, `KNOWN-LIMITATIONS`.
3. **Phase 4 — Design System (`design-unique` Mode B)** :
   - Direction artistique dédiée pour SolarCalc (distincte des directions déjà utilisées dans `directions-deja-utilisees.md`) : **« Atelier Héliotechnique »** — technique, lumineux, rigoureux : fond papier technique chaud (`#F7F6F2`), surface carte blanche (`#FFFFFF`), encres bleu-ardoise profond (`#14202B`), couleur d'action unique bleu pétrole ingénierie (`#0F5C6E`), accent solaire cuivre/ambre mesuré (`#C26D0E`) réservé aux indicateurs photovoltaïques et à la signature visuelle (filet supérieur 3 px cuivre + cartouches de référence mono), polices locales `@fontsource/ibm-plex-sans` + `@fontsource/ibm-plex-mono` + `@fontsource/space-mono` (ou `@fontsource/outfit` + `@fontsource/ibm-plex-sans` + `@fontsource/ibm-plex-mono` — zéro `Inter` !).
   - Consigner dans `docs/DESIGN.md` et enregistrer dans `directions-deja-utilisees.md`.
   - Verrouiller Tailwind v4 (`--color-*: initial`, `--brand-*`) dans `resources/css/app.css`.
   - Créer `resources/js/lib/format.ts`, composants accessibles (`Primitives.tsx`, `DataTable`, `Pagination`, `ConfirmDialog`, `Tabs`, `KpiCard`, `EmptyState`, `Breadcrumb`, `ProjectContextBar`) + `docs/COMPONENTS.md`.
   - Créer la route et page `/style-guide` utilisant exclusivement les vrais composants.
   - Mettre à jour `AppLayout.tsx` (navigation enrichie avec **Calculateurs rapides**, déconnexion dans le drawer mobile, gating `Administration`, responsive en-tête) et toutes les pages métier en conservant 100 % des actions inventoriées.
4. **Phase 5 — Moteur de calcul scientifique & Données** :
   - Migration additive `2026_12_06_100000_evolve_solarcalc_v2_schema.php`.
   - `UnitConverter` + `formulas` sur `EngineResult` + suppression des arrondis prématurés (`IecCableTables`, `PvSizingEngine`).
   - `ChargeControllerSizingEngine` (MPPT & PWM) + intégration `SolarStudyController` & `Solar/Show`.
   - `StandaloneElectricalEngine` (DC, AC 1~, AC 3~, Installations) + `CalculatorController` & page `/calculators`.
   - Enrichissement `EnergyBalanceEngine` (`voltage_v`, `nominal_current_a`, `usage_days_per_week`, répartition par catégorie).
   - Suite de tests unitaires cas de référence (`tests/Unit/Engine/`).
5. **Phase 6 — Éditeur de schémas électriques v2** :
   - Découpage propre de `ElectricalEditor` + lazy-load `pdfjs-dist` (`import()`).
   - 10 familles de schémas + `iecLibrary.ts` enrichie (30+ symboles, index `Map`, ports PE, polarité, contacts puissance/commande).
   - Nouveau `core/validation.ts` (10 règles incluant polarité, tensions, courants, protections manquantes, nœuds flottants, doublons, cohérence calculs↔schémas).
   - Export **PNG** (`exporters/pngExporter.ts`), correction rotation dans `dxfExporter.ts`, duplication de nœud & duplication de schéma (`POST .../diagrams/{diagram}/duplicate`), raccourcis clavier (`Ctrl+Z/Y`, `Suppr`, `R`, `Esc`), alerte modifications non enregistrées.
6. **Phase 7 — Intégration Projets, Devis, Rapports & Sécurité P0/P1** :
   - Correctifs sécurité P0/P1 : rejet SVG underlay + en-têtes `nosniff`/CSP sandbox, `MYSQL_PWD` + `--result-file` dans `BackupService`, scoping IDOR `default_norm_profile_id` & `equipment_item_id`, échappement Dompdf & `Content-Disposition`, rate limiters, permissions `studies.view`/`diagrams.view`/`reports.generate`, `ReportPolicy`, blocage auto-rétrogradation admin, `url:http,https`, `DatabaseSeeder` protégé en prod, désactivation 2FA/Passkeys non câblés.
   - Projets : duplication, archivage/restauration, visibilité privé/partagé, variantes comparables, historique consultable des calculs.
   - Devis : édition ligne `PUT /quotations/{q}/items/{i}`, suppression devis UI, labels FR.
   - Rapports : formules & normes versionnées dans PDF + **Export Excel (`.xls` multi-onglets) & CSV** pour projets/études et devis.
   - Élimination des N+1 majeurs & nettoyage du code mort (`welcome.blade.php`, `app.js`, `bootstrap.js`).
7. **Phase 8 & 9 — QA, Contrôle visuel, Tests & Livraison** :
   - PHPUnit complet, Vitest (engine + format + composants UI), `tsc --noEmit`, `npm run build`, inspection visuelle réelle, mise à jour `docs/PROGRESS.md` & `docs/KNOWN-LIMITATIONS.md`, commits locaux propres par phase.
