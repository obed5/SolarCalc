# SolarCalc — Plan de Réalisation & Jalons (Phases 3 à 8)

## Phase 3 — Socle Applicatif, MySQL, Auth, RBAC & UI Principale
1. Initialiser Git + installer Laravel 13 (`composer create-project`), Inertia 3, React 19, TypeScript, Tailwind CSS 4, Vite 8, Fortify, Spatie Permission, Dompdf, PHPUnit 12.5, Vitest 5.
2. Configurer MySQL 8.4 (`.env`, bases `solarcalc` et `solarcalc_test`) et vérifier la connexion.
3. Écrire les migrations MySQL de base : `organizations`, `users`, RBAC (`roles`/`permissions`), `norm_profiles`, `exchange_rates`, `activity_logs`, `backup_records`, `clients`, `projects`, `buildings`.
4. Implémenter les seeders : profils normatifs IEC (International, RDC, Europe), rôles & permissions (5 rôles), organisation & comptes de démonstration clairement identifiés.
5. Implémenter l'authentification, les Policies multi-tenant + RBAC, le layout principal moderne (sidebar, topbar, breadcrumbs, alertes, badge démo), le Dashboard, et les modules CRUD **Clients**, **Projets** et **Bâtiments**.
6. **Validation Phase 3** : migrations fraîches MySQL, tests Feature Auth/RBAC/Isolation/CRUD verts, `tsc --noEmit` et `npm run build` verts.

## Phase 4 — Catalogue & Moteurs de Calcul avec Tests de Référence
1. Migrations & module **EquipmentCatalog** (7 catégories, validation stricte des specs par catégorie, gestion fiches techniques, seed catalogue démo `is_demo = true` sourcé).
2. Implémentation des moteurs purs dans `app/Engine/` + DTOs :
   - `EnergyBalanceEngine` + tests unitaires.
   - `PvSizingEngine`, `BatterySizingEngine`, `InverterSizingEngine` + tests unitaires.
   - `SystemCompatibilityEngine` ($V_{oc}$ à froid, $V_{mppt}$ à chaud, courants, BMS, erreurs/avertissements/hypothèses/manquants) + tests unitaires de référence (cas nominaux, limites, données manquantes).
   - `ElectricalCalculationEngine` (mono/tri, sections IEC 60364-5-52, chute de tension, ampacité, protections, $I_{cc}$ simplifié, terre, équilibrage phases) + tests unitaires de référence.
3. Migrations `appliances`, `calculation_runs`, `electrical_boards`, `electrical_circuits`.
4. Services applicatifs transactionnels (avec versionnage immuable) + pages React/Inertia ergonomiques (formulaires, graphiques profil 24 h, panneau structuré d'erreurs/avertissements/hypothèses/données manquantes, historique des versions d'études).
5. **Validation Phase 4** : 100 % des tests unitaires moteur + tests Feature métier verts.

## Phase 5 — Éditeur Électrique & Plans Architecturaux
1. Migrations `diagrams` et `diagram_versions` + contrôleurs/policies/validation.
2. Développement du module indépendant `resources/js/modules/electrical-editor/` :
   - Noyau documentaire, géométrie, snap, zoom/pan, rotation, alignement, undo/redo, netlist, numérotation automatique.
   - Bibliothèque de symboles SVG IEC (PV, AC/DC, commande, moteurs, TGBT, transfo, GE) + symboles d'implantation architecturale.
   - Mode **Plan Architectural** (murs cotés, pièces avec surface, portes, fenêtres, implantation prises/interrupteurs/luminaires/tableaux).
   - Exporters **SVG**, **DXF** et **PDF**.
3. Sauvegarde, historique de versions et réouverture fidèle reliés aux bâtiments.
4. **Validation Phase 5** : tests Vitest du noyau/netlist/DXF + tests Feature persistance/versionnage.

## Phase 6 — Simulation Horaire, Devis USD/CDF, Rapports PDF & Administration
1. `HourlySimulationEngine` (24 h et 8 760 h) + tests de conservation d'énergie + UI courbes SOC/Production/Consommation/ENS.
2. Module **Quotations** : génération BOM depuis études, lignes personnalisées, main-d'œuvre, transport, marges, taxes, bi-devise **USD/CDF** avec taux configurable et figé + tests comptables.
3. Module **Reports** : composition et génération **PDF** réelle via `dompdf/dompdf` (bilan, dimensionnement, compatibilité, courbes SVG, notes de calcul, schémas SVG, BOM, devis, avertissements réglementaires).
4. Module **Administration** : paramètres organisation, unités, profils normatifs par pays, gestion utilisateurs/rôles, journal d'activité filtrable, sauvegardes MySQL (`mysqldump` + ZIP + checksum SHA-256).
5. **Validation Phase 6** : tests unitaires & Feature sur simulation, devis, génération PDF (vérification binaire `%PDF-`), administration et backup.

## Phase 7 — Vérification Complète, Sécurité & E2E
1. Exécution complète `php artisan test` (Unit + Feature + Isolation multi-tenant + RBAC + Sécurité).
2. Exécution complète `npx vitest run`, `npx tsc --noEmit`, `npm run build`.
3. Scénario complet de bout en bout vérifié contre MySQL 8.4 :
   `Organisation -> Client -> Projet -> Bâtiment -> Bilan -> PV -> Batteries -> Onduleur -> Compatibilité -> Calculs électriques -> Simulation -> Schéma + Plan -> Devis USD/CDF -> Rapport PDF`.
4. Correction de toutes les anomalies avant clôture.

## Phase 8 — Documentation d'Exploitation & Déploiement VPS
1. Création de `docs/INSTALLATION.md` (Windows/Laragon & Ubuntu/Linux).
2. Documentation complète de `.env.example`, cron/queue, stratégie de sauvegardes MySQL & restauration.
3. Création de `docs/DEPLOYMENT_VPS.md` (Nginx, PHP-FPM 8.3, MySQL 8.4, Supervisor, SSL Certbot, durcissement sécurité, checklist production).
4. Mise à jour finale de `docs/PROGRESS.md`.
