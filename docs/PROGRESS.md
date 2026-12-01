# SolarCalc — Suivi d'Avancement (`PROGRESS.md`)

> Dernière mise à jour : 2026-12-01  
> Stack validée : **Laravel 13 · PHP 8.3 · React 19 · TypeScript · Inertia 3 · Tailwind CSS 4 · Vite 8 · MySQL 8.4**

---

## Décisions d'Architecture Validées

| Sujet | Décision | Justification |
|---|---|---|
| **SGBD** | **MySQL 8.4** (`InnoDB`, `utf8mb4_unicode_ci`) | Choix validé par le commanditaire ; MySQL 8.4.3 disponible localement via Laragon ; support natif `JSON`, `DECIMAL`, `CHECK` et transactions ACID. |
| **Multi-tenancy** | Isolation par **Organisation** (`organizations`) | Permet la collaboration d'équipes (ingénieurs, techniciens, lecteurs) sur les projets d'un même bureau d'études avec cloisonnement strict entre organisations. |
| **RBAC** | 5 rôles : `super_admin`, `admin`, `engineer`, `technician`, `viewer` | Géré via `spatie/laravel-permission ^8.5` + Policies Laravel vérifiant l'appartenance à l'organisation. |
| **Tests PHP** | `phpunit/phpunit ^12.5` | Compatible PHP 8.3 et Laravel 13 (PHPUnit 13 / Pest 5 exigent PHP 8.4). |
| **Génération PDF** | `dompdf/dompdf ^3.1` derrière `App\Domains\Reports\Services\PdfRenderer` | Zéro dépendance à un wrapper tiers en retard sur Laravel 13. |
| **Éditeur Électrique** | Module TypeScript indépendant (`resources/js/modules/electrical-editor/`) | Rendu vectoriel SVG + netlist topologique + export natif SVG / PDF / DXF + testable unitairement via Vitest. |
| **Rigueur métier** | Aucune caractéristique inventée ; données démo isolées (`is_demo = true`) | Chaque équipement enregistre source et fiche technique ; chaque calcul conserve entrées, unités, hypothèses, avertissements, données manquantes et `engine_version`. |

---

## État des Phases

| Phase | Intitulé | Statut | Détails |
|---|---|---|---|
| **Phase 1** | Audit dépôt, environnement, versions & risques | ✅ Terminée | Dépôt vierge audité, PHP 8.3.16 / Node 24.12 / Composer 2.9 / MySQL 8.4.3 vérifiés, matrice de compatibilité établie, MySQL validé. |
| **Phase 2** | Spécifications, Architecture, Modèle MySQL & Plans | ✅ Terminée | 7 documents techniques complets rédigés dans `docs/` (spécifications, architecture, ERD MySQL 8.4, moteur de calcul IEC, éditeur électrique/archi, roadmap). |
| **Phase 3** | Squelette Laravel 13 + React 19, Migrations, Auth, RBAC & UI principale | ✅ Terminée | Laravel 13.44.1, Inertia 3.8/3.11, React 19.3, TS 5.9, Tailwind 4.3, Vite 8.4, MySQL 8.4.3 (`solarcalc` & `solarcalc_test`), Fortify, Spatie Permission (5 rôles), isolation multi-tenant, CRUD Clients/Projets/Bâtiments, 7 tests PHPUnit MySQL verts, `tsc` + `vite build` verts. |
| **Phase 4** | Catalogue & Moteurs de calcul (PV, Batteries, Onduleurs, Compatibilité, Électrique) | ✅ Terminée | Catalogue 7 catégories + traçabilité fiches techniques, moteurs purs `app/Engine/` (Bilan, PV, Batteries/BMS, Compatibilité IEC 62548, Calculs électriques IEC 60364/60909), stockage immuable `calculation_runs`, interfaces React + Recharts, 21 tests PHPUnit verts (99 assertions). |
| **Phase 5** | Éditeur de schémas électriques & Plans architecturaux | ✅ Terminée | Module indépendant `electrical-editor` (24+ symboles IEC/Archi, connexions ports/netlist, grille, zoom, rotation 90°, alignement, calques, undo/redo, plan architectural murs/pièces/portes/fenêtres, exports SVG/DXF AC1009/PDF), persistance versionnée MySQL (`diagrams`, `diagram_versions`), Vitest + PHPUnit verts. |
| **Phase 6** | Simulation horaire, Devis USD/CDF, Rapports PDF & Administration | ✅ Terminée | `HourlySimulationEngine` (24h & 8760h + conservation énergie), Devis USD/CDF avec auto-BOM & taux figé, Rapports PDF complets Dompdf (calculs + schémas SVG + devis + avertissements), Administration (organisation, taux, normes IEC, utilisateurs RBAC, journal, sauvegardes MySQL ZIP + SHA-256). |
| **Phase 7** | Tests Backend, Frontend, Sécurité & E2E | ✅ Terminée | `php artisan test` : **28 passed (160 assertions)** sur MySQL 8.4 ; `npx vitest run` : **5 passed (5)** ; `npx tsc --noEmit` : 0 erreur ; `npm run build` Vite 8.4.0 vert ; `migrate:fresh --seed` + audits sécurité exécutés. |
| **Phase 8** | Documentation d'installation locale, `.env`, sauvegardes & déploiement VPS | ✅ Terminée | Guides complets rédigés : `docs/INSTALLATION.md`, `docs/DEPLOYMENT_VPS.md`, `.env.example` documenté. |

---

## Journal des Étapes

- **[2026-11-30] Phase 1 terminée** : Audit complet du poste Windows/Laragon, vérification live Packagist & npm, identification des incompatibilités PHP 8.4, arbitrage SGBD résolu en faveur de **MySQL 8.4**.
- **[2026-11-30] Phase 2 lancée** : Création de `docs/PROGRESS.md`, `docs/SPECIFICATIONS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/CALCULATION_ENGINE.md`, `docs/ELECTRICAL_EDITOR.md` et `docs/ROADMAP.md`.
- **[2026-11-30] Phase 3 terminée** : Socle Laravel 13 + React 19 + Inertia 3 + Tailwind 4 + Vite 8 configuré sur MySQL 8.4.3 ; migrations, seeders (RBAC 5 rôles, 3 profils normatifs IEC, organisation démo), policies multi-tenant, CRUD Clients / Projets / Bâtiments et UI principale livrés et vérifiés (`php artisan test` : 7/7 verts, `npx tsc --noEmit` : 0 erreur, `npm run build` : 606 ms).
- **[2026-11-30] Phase 4 terminée** : Catalogue administrable 7 catégories (`equipment_items`) avec traçabilité fiches techniques, moteurs purs `app/Engine/` (Bilan énergétique, PV, Batteries/BMS, Compatibilité strings $V_{oc}$/$V_{mpp}$/BMS, Calculs électriques IEC 60364/60909), snapshots immuables `calculation_runs`, interfaces React + Recharts, 21 tests PHPUnit (99 assertions) verts.
- **[2026-11-30] Phase 5 terminée** : Éditeur électrique indépendant (`resources/js/modules/electrical-editor/`) + plans architecturaux (murs, pièces, portes, fenêtres, appareillages), 24 symboles IEC vectoriels, netlist avec détection d'incompatibilité DC/AC, BOM automatique, exports SVG / DXF (AC1009) / PDF (Dompdf), persistance versionnée MySQL (`diagrams`, `diagram_versions`), tests Vitest (4/4) et PHPUnit (23/23) verts.
- **[2026-11-30] Phase 5.5 terminée** : Import de plans d'architectes (**PDF** multi-pages via `pdfjs-dist`, **PNG/JPG/WebP/SVG** en fond de plan opacité réglable avec stockage privé isolé par organisation et incrustation PDF, **DXF ASCII** vectoriel `LINE`/`LWPOLYLINE`/`CIRCLE`/`TEXT`) + outil de **calibration d'échelle 2 points** calculant murs, surfaces et métrés câbles en mètres réels (`vitest` 5/5, `Phase5ElectricalEditorTest` 3/3 verts).
- **[2026-11-30] Phases 6, 7 & 8 terminées** : `HourlySimulationEngine` (24h & 8760h conservatif), Devis bi-devise USD/CDF avec auto-BOM, Rapports PDF consolidés (Dompdf), Administration complète (organisation, taux, normes IEC, utilisateurs RBAC, journal d'activité, sauvegardes MySQL ZIP + SHA-256), suite complète **28 tests PHPUnit (160 assertions)** + **5 tests Vitest** + `tsc` + build Vite 8 verts, et documentation complète d'installation locale & déploiement VPS (`docs/INSTALLATION.md`, `docs/DEPLOYMENT_VPS.md`).
- **[2026-12-01] Pack 1 (Finition v1.0 & Performance) terminé** : Code-splitting Inertia/Vite 8 (bundle initial `app.js` réduit de **75 %** : 447 Ko → 113,6 Ko gzip), sélecteur visuel de profil horaire 24 h + édition complète Appareils, Projets, Bâtiments, Circuits IEC, Catalogue (+ upload/téléchargement sécurisé de fiches techniques PDF), gestion complète utilisateurs/rôles/activation/mot de passe en Administration (`php artisan test` : **31 passed / 177 assertions**, `vitest` : 5/5, `tsc` : 0 erreur).
- **[2026-12-01] Pack 2 (Éditeur CAO & Plans Pro) terminé** : Outil polyligne multi-segments **Gaine / Câble** (`cable_run`) suivant les murs avec métré calibré en mètres réels (`cableTotals`) et export SVG/DXF, **auto-génération 1 clic** du schéma unifilaire IEC à partir des études du bâtiment (`pv_sizing`, `battery_sizing`, `compatibility`, `electrical_circuits`) en version immuable, **synchronisation 1 clic BOM + métrés câbles (+10 % marge de pose)** des schémas vers les Devis USD/CDF, et contrôles fins du fond de plan (**X**, **Y**, **largeur** proportionnelle, **rotation 90°**). Vérifié : `php artisan test` **32 passed (187 assertions)**, `vitest` **6 passed (6)**, `tsc --noEmit` 0 erreur, build Vite 8 vert.
