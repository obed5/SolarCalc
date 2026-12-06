# SolarCalc — Audit Général du Projet (`PROJECT-AUDIT.md`)

> Date d'audit : 2026-12-06  
> Dépôt audité : `e:\LOGICIEL\SolarCalc` (branche `master`, commit `1e1c660`)  
> Stack réelle vérifiée : **Laravel 13 (`^13.0`) · PHP 8.3.16 · React 19 (`19.3.1`) · TypeScript `5.9.3` · Inertia 3 (`3.8`/`3.11`) · Tailwind CSS 4 (`4.3.5`) · Vite 8 (`8.4.0`) · MySQL 8.4.3 · Fortify `1.44` · Spatie Permission `8.5` · Dompdf `3.1.6` · Ziggy `2.7` · Recharts `3.11.3` · `pdfjs-dist` `6.5` · PHPUnit `12.5` · Vitest `5.1`**

---

## 1. Synthèse exécutive

SolarCalc dispose déjà d'une architecture modulaire sérieuse et fonctionnelle :
- **Backend modulaire par domaines** (`app/Domains/*`) et **moteurs de calcul purs** (`app/Engine/*`, découplés d'Eloquent/HTTP/React) couvrant le bilan énergétique 24 h, le dimensionnement PV, les batteries/BMS, la compatibilité strings/onduleur IEC 62548, les calculs électriques IEC 60364/60909 (chute de tension, sections, Icc simplifié, prise de terre, équilibrage L1/L2/L3) et la simulation horaire 24 h / 8 760 h.
- **Éditeur CAO/schémas indépendant** (`resources/js/modules/electrical-editor/`) avec 20 symboles vectoriels, import PDF/Image/DXF ASCII, calibration d'échelle 2 points, tracés multi-segments de gaines/câbles, auto-génération unifilaire et exports SVG / DXF / PDF.
- **Chaîne métier complète** : multi-tenant par Organisation, 5 rôles RBAC, Clients → Projets → Bâtiments, Catalogue matériel traçable (fiches techniques PDF), Devis bi-devises USD/CDF, Rapports PDF consolidés Dompdf et Administration (sauvegardes MySQL ZIP + SHA-256).
- **Ligne de base vérifiée** : `php artisan test` **32 passed (187 assertions)**, `vitest` **6 passed (6)**, `tsc --noEmit` **0 erreur**.

Cependant, par rapport à la vision cible d'un **logiciel professionnel d'ingénierie solaire et électrique**, l'audit révèle des manques critiques en **sécurité**, **complétude métier**, **rigueur scientifique**, **ergonomie/design system**, **éditeur de schémas** et **couverture de tests**.

---

## 2. Diagnostic par pilier

### 2.1 Fonctionnel & Ingénierie
- **Opérationnel** : CRUD Clients/Projets/Bâtiments, Catalogue matériel 7 catégories, Bilan énergétique 24 h, Dimensionnement PV, Batteries/BMS, Compatibilité strings/onduleur, Calculs circuits IEC 60364, Simulation 24 h/8 760 h, Éditeur de schémas + plans architecturaux, Devis USD/CDF, Rapports PDF, Administration.
- **Incomplet ou manquant par rapport à la cible** :
  1. **Gestion de projets** : pas de **duplication** de projet, pas d'**archivage/restauration** explicite (seulement soft-delete destructif sans vue archives), pas de **variantes/scénarios comparables**, pas de **partage / visibilité privé vs équipe** (`project_members`), pas de vue globale d'**historique des calculs**.
  2. **Étude des besoins énergétiques** : champs `voltage_v`, `current_a`, `usage_days_per_week` / jours d'utilisation absents des appareils ; `simultaneity_factor` non exposé dans la modale UI ; pas de comparaison de scénarios de charge.
  3. **Dimensionnement solaire** : **aucun moteur ni écran de dimensionnement des régulateurs de charge (MPPT / PWM)** (`mppt_controller` est même requêté puis jeté dans `SolarStudyController.php:40,52-54` !). Pas d'onglet dédié au dimensionnement d'onduleur autonome (`inverter_sizing` présent en enum DB mais jamais utilisé).
  4. **Calculs électriques indépendants** : aucun **module autonome accessible sans projet** (Loi d'Ohm DC, puissance/énergie, série/parallèle, AC monophasé P/S/Q/cos φ, AC triphasé, éclairage/prises/circuits spécialisés, chute de tension, protections différentielles/surintensités/surtensions, mise à la terre). `ElectricalBoard` (tableaux électriques) existe en DB mais n'a aucune route/UI.
  5. **Moteur de calcul & fiabilité scientifique** :
     - Pas de **système de conversion d'unités** dédié (`app/Engine/Support/UnitConverter.php`).
     - Pas de **métadonnées de formules documentées, conditions de validité et limites** exposées dans `EngineResult` et dans les rapports PDF.
     - **Arrondis prématurés** observés sur certains résultats intermédiaires (`IecCableTables::temperatureFactor` arrondi à 3 décimales avant multiplication ; `PvSizingEngine` utilise `round` sur `requiredAreaM2` avant la comparaison toiture).
     - `norm_profiles` ne gère pas encore explicitement `version` / `edition`, `domain_of_application` et `limits_notes`.
  6. **Éditeur de schémas électriques** :
     - 5 modes seulement sur les **10 familles cibles** (manquent DC, AC monophasé, AC triphasé, Tableau électrique, Distribution, Protection, Mise à la terre explicites).
     - Seulement **2 règles de vérification** dans `engine.ts` (`ORPHAN_WIRE`, `ELECTRICAL_DOMAIN_MISMATCH`) : manquent composants non raccordés, connexions incomplètes, erreurs de polarité DC, incompatibilités tension/courant, protections manquantes, doublons de repères, et **cohérence calculs ↔ schémas**.
     - Manquent : export **PNG**, **duplication** de schéma/nœud, ports **PE** sur les équipements, contacts puissance/auxiliaires sur contacteur, symboles relais auxiliaire / arrêt d'urgence / parafoudre AC / barrette de terre / moteur 1~, annotations visibles sur conducteurs.
  7. **Devis & Rapports** :
     - `QuotationController` n'a **aucune route `updateItem`** alors que `syncDiagramBom` crée des lignes à `$0.00` !
     - Pas d'**export Excel / tableur** (`.xlsx` / `.csv` structuré UTF-8 BOM) pour études, bilans, circuits et devis.
     - Les rapports PDF n'incluent pas encore les **formules utilisées** ni la traçabilité complète des versions normatives.

### 2.2 Sécurité (résumé — détail dans `docs/audit/SECURITY-AUDIT.md`)
- **4 P0** : XSS stocké via fond de plan `.svg` (`DiagramController:143,155-169`), mot de passe MySQL en argument CLI `--password=` (`BackupService:57`) + fuite `stderr`, IDOR inter-org sur `default_norm_profile_id` (`AdminController:74`) et `equipment_item_id` (`QuotationController:120`), auto-inscription publique non throttlée (`config/fortify.php:165`).
- **8 P1** : HTML non échappé dans Dompdf (`ReportService:293`, `DiagramService:180`), `Content-Disposition` non assaini (`DiagramController:130`), 2FA/Passkeys activés sans trait `TwoFactorAuthenticatable`, absence de `throttle` sur endpoints lourds, permissions `studies.view`/`diagrams.view` non vérifiées, `viewer` pouvant générer des PDF, sondage d'existence inter-tenants pré-autorisation, bugs de contexte `super_admin`.

### 2.3 UX/UI & Design System (résumé — détail dans `docs/audit/UX-AUDIT.md`)
- **Aucun `docs/DESIGN.md`, aucun `/style-guide`, aucun `docs/COMPONENTS.md`** ; police `Inter` (interdite par `design-unique`), palette Tailwind `slate`/`amber` par défaut, tokens `--color-brand-*` inutilisés.
- **Pagination cassée** sur les 5 écrans paginés (`Clients`, `Projects`, `Catalog`, `Quotations`, `Reports`) : impossible d'accéder à la page 2.
- **Gating RBAC absent** sur 5 pages (`Solar`, `ElectricalCalc`, `Simulation`, `Quotations/Show`, `Reports`).
- **Accessibilité** : `0` attribut `aria-*`, `htmlFor` absent sur `InputField`/`SelectField`, `Modal` sans Escape/focus/role dialog, contrastes `text-slate-400` (~2.5:1) insuffisants.
- **Mobile** : déconnexion impossible dans le drawer mobile (`AppLayout:159-174`), `ElectricalEditor` inutilisable sur mobile (528 px de panneaux fixes).
- **Navigation** : pas de fil d'Ariane ni de barre de contexte Projet/Bâtiment ni d'accès direct aux calculateurs autonomes.

### 2.4 Dette technique & Performance (résumé — détail dans `docs/audit/TECHNICAL-DEBT.md`)
- `ElectricalEditor.tsx` monolithique (**84 Ko / 1 552 lignes**) re-rendant jusqu'à 12 000 primitives SVG à 60 Hz sur `onMouseMove`, et important `pdfjs-dist` statiquement (chunk `558 Ko` + worker `1,24 Mo`).
- Requêtes **N+1** dans `QuotationService`, `ReportService`, `ElectricalStudyController` et `HandleInertiaRequests`.
- Code mort : `resources/views/welcome.blade.php` (73 Ko), `resources/js/app.js`, `bootstrap.js`, `zod` inutilisé.
- Déficit de tests Frontend (**1 seul fichier Vitest**, 0 test composant React) et Backend (0 test Auth/Dashboard/destroy/isolation sur plusieurs routes).

---

## 3. Plan de refonte priorisé

| Phase | Priorité | Livrables clés | Risques & dépendances | Critères d'acceptation |
|---|---|---|---|---|
| **Phase 1** | P0 | `docs/audit/{PROJECT-AUDIT,FUNCTIONAL-INVENTORY,TECHNICAL-DEBT,UX-AUDIT,SECURITY-AUDIT}.md` | Aucune régression (lecture seule) | Tous les constats sourcés fichier:ligne |
| **Phase 2 & 3** | P0 | `docs/{PROJECT-VISION,PROJECT-AUDIT,FUNCTIONAL-SPECIFICATION,TECHNICAL-ARCHITECTURE,DATABASE-DESIGN,CALCULATION-ENGINE,ELECTRICAL-SCHEMATICS,STANDARDS-AND-ASSUMPTIONS,TEST-STRATEGY,IMPLEMENTATION-PLAN,KNOWN-LIMITATIONS}.md` | Cohérence schéma DB & moteurs | Spécifications exhaustives et formules sourcées |
| **Phase 4** | P0 | `docs/DESIGN.md`, `docs/COMPONENTS.md`, tokens Tailwind v4 (`--brand-*`, polices locales `@fontsource`), composants `ui/` accessibles, page `/style-guide`, mise à jour `AppLayout` + navigation + mobile | Ne perdre aucune action existante (`FUNCTIONAL-INVENTORY.md`) | Conformité `design-unique`, contraste ≥ 4.5:1, responsive 360–1440 px |
| **Phase 5** | P0 | `UnitConverter`, métadonnées formules/limites sur `EngineResult`, `ChargeControllerSizingEngine` (MPPT/PWM), `StandaloneElectricalEngine` (DC, AC 1~, AC 3~, installations), enrichissement `Appliance` (tension/courant/jours), normes versionnées, tests cas de référence | Préserver 100 % des 32 tests PHPUnit existants | Zéro arrondi prématuré, cas de référence vérifiés par PHPUnit |
| **Phase 6** | P1 | Découpage `ElectricalEditor` + lazy-load `pdfjs-dist`, 10 familles de schémas, symboles enrichis (PE, contacts puissance/aux, relais KA, AU, SPD AC, barrette PE, moteur 1~, disjoncteur DC, boîte jonction), moteur de validation étendu (polarité, tensions, courants, protections manquantes, nœuds flottants, cohérence calculs), export PNG, duplication, fix rotation DXF | Préserver format `DiagramDocument` v1.0 rétrocompatible | `vitest` étendu vert, bundle éditeur allégé, 0 régression SVG/DXF/PDF |
| **Phase 7** | P0/P1 | Sécurité P0/P1 (`SECURITY-AUDIT.md`), duplication/archivage/variantes/visibilité projets, historique consultable des calculs, `PUT quotations/{q}/items/{i}`, **Calculateurs autonomes** (`/calculators`), **Export Excel/CSV**, Rapports PDF enrichis (formules + normes), Pagination & RBAC UI sur toutes les pages | Migrations réversibles, isolation multi-tenant stricte | Toutes les failles P0/P1 corrigées et couvertes par tests |
| **Phase 8 & 9** | P0 | Suite complète PHPUnit + Vitest + `tsc` + `npm run build` + contrôle visuel `/style-guide` et pages clés + mise à jour `docs/PROGRESS.md` & `docs/KNOWN-LIMITATIONS.md` | Environnement MySQL local `solarcalc_test` | 100 % des tests verts, 0 erreur TS, build propre, commits locaux propres |
