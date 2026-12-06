# SolarCalc — Inventaire Fonctionnel Complet (`FUNCTIONAL-INVENTORY.md`)

> Date : 2026-12-06  
> Objectif : Cartographier de manière exhaustive toutes les routes Backend, pages Frontend, formulaires, permissions et manques afin de garantir **zéro régression fonctionnelle** pendant la refonte (Principe 4 de `design-unique`).

---

## 1. Inventaire des domaines et routes Backend (`routes/web.php`)

| Domaine | Routes actives | Contrôleur / Policy | Validation | État |
|---|---|---|---|---|
| **Auth (Fortify)** | `/login`, `/logout`, `/register`, `/forgot-password`, `/reset-password`, `/user/profile-information`, `/user/password` | Fortify + `CreateNewUser` | Fortify / `PasswordValidationRules` | Opérationnel (2FA/Passkeys activés en config sans trait sur `User`) |
| **Dashboard** | `GET /`, `GET /dashboard` | `DashboardController` (`auth`, `org.context`) | — | Opérationnel |
| **Clients** | `GET/POST /clients`, `PUT/DELETE /clients/{client}` | `ClientController` + `ClientPolicy` | `ClientRequest` | Opérationnel (bloque suppression si projets actifs) |
| **Projets** | `GET/POST /projects`, `GET/PUT/DELETE /projects/{project}` | `ProjectController` + `ProjectPolicy` | `ProjectRequest` | Core CRUD OK ; manque duplication, archivage/restauration, variantes, partage |
| **Bâtiments** | `POST /projects/{p}/buildings`, `GET/PUT/DELETE .../{building}` | `BuildingController` + `BuildingPolicy` | `BuildingRequest` | Opérationnel |
| **Catalogue** | `GET/POST /catalog`, `PUT/DELETE /catalog/{equipment}`, `GET /catalog/{equipment}/datasheet` | `EquipmentController` + `EquipmentPolicy` | `EquipmentRequest` | Opérationnel (PDF joint OK ; specs `mppt_controller`/câbles/protections non validées) |
| **Bilan énergétique** | `GET .../energy`, `POST/PUT/DELETE .../energy/appliances*`, `POST .../energy/run` | `EnergyStudyController` + `BuildingPolicy` + `studies.run` | Inline (dupliquée) | Opérationnel ; manque `voltage_v`, `current_a`, `usage_days`, `studies.view` |
| **Solaire & Compatibilité** | `GET .../solar`, `POST .../solar/{pv,battery,compatibility}` | `SolarStudyController` + `BuildingPolicy` + `studies.run` | Inline | PV/Batterie/Compatibilité OK ; manque **Régulateur MPPT/PWM** et onglet onduleur autonome |
| **Calculs électriques** | `GET .../electrical`, `POST/PUT/DELETE .../electrical/circuits*`, `POST .../electrical/run` | `ElectricalStudyController` + `BuildingPolicy` + `studies.run` | Inline (dupliquée) | Circuits + Terre + Équilibrage OK ; `ElectricalBoard` non branché ; pas de calculateurs indépendants |
| **Simulation horaire** | `GET .../simulation`, `POST .../simulation/run` | `SimulationController` + `BuildingPolicy` + `studies.run` | Inline | Opérationnel (24 h et 8 760 h conservatif) |
| **Schémas électriques** | `GET/POST .../diagrams`, `GET/DELETE .../diagrams/{d}`, `POST .../versions`, `POST .../auto-generate`, `POST/GET .../underlay`, `GET .../export/pdf` | `DiagramController` + `DiagramPolicy` | Inline | Opérationnel ; manque duplication, export PNG, 5 familles de schémas manquantes |
| **Devis USD/CDF** | `GET/POST /quotations`, `GET/PUT/DELETE /quotations/{q}`, `POST/DELETE .../items*`, `POST .../sync-diagram-bom` | `QuotationController` + `QuotationPolicy` | Inline | Incomplet : **route `PUT .../items/{item}` absente**, pas de versionnage devis |
| **Rapports PDF** | `GET /reports`, `POST /reports/generate`, `GET /reports/{r}/download` | `ReportController` (sans Policy) | Inline | PDF opérationnel ; manque **Export Excel**, formules dans le PDF, `ReportPolicy` |
| **Administration** | `GET /admin`, `PUT /admin/organization`, `POST/PATCH /admin/users*`, `POST /admin/{exchange-rates,norm-profiles,backups}`, `GET /admin/backups/{b}/download` | `AdminController` (sans Policy) | Inline (`notes` backup non validé) | Partiel ; manque édition profils normatifs, pagination logs, gestion orgs |

---

## 2. Inventaire des 20 écrans Frontend (`resources/js/pages/`) — Contrat de non-régression

Chaque action listée ci-dessous **doit être conservée** lors de la refonte UI :

1. **`Auth/Login.tsx`** : `POST /login` (`email`, `password`, `remember`), liens `/forgot-password`, `/register`, boutons de pré-remplissage démo conditionnés par `app.demo_mode`.
2. **`Auth/Register.tsx`** : `POST /register` (`organization_name`, `name`, `email`, `password`, `password_confirmation`), lien `/login`.
3. **`Auth/ForgotPassword.tsx`** : `POST /forgot-password` (`email`), lien `/login` (+ à corriger : afficher `status`).
4. **`Auth/ResetPassword.tsx`** : `POST /reset-password` (`token`, `email`, `password`, `password_confirmation`).
5. **`Dashboard/Index.tsx`** : 5 KPIs org, 6 projets récents (lien `projects.show`), 8 activités récentes, CTA `projects.index`.
6. **`Clients/Index.tsx`** : Filtres `search`/`type`, tableau clients, modale création/édition (`clients.store`/`update`), suppression (`clients.destroy`) ; permissions `clients.{create,update,delete}`.
7. **`Projects/Index.tsx`** : Filtres `search`/`status`, grille projets (lien `projects.show`), modale création (`projects.store` avec contrôle source HSP) ; permission `projects.create`.
8. **`Projects/Show.tsx`** : Cartes synthèse site/météo/norme, grille bâtiments (lien `projects.buildings.show`), modales édition projet (`projects.update`) et ajout bâtiment (`projects.buildings.store`), archivage (`projects.destroy`) ; permissions `projects.{update,delete}`, `buildings.create`.
9. **`Buildings/Show.tsx`** : Caractéristiques bâtiment, modale édition (`projects.buildings.update`), archivage (`destroy`), 8 cartes d'accès aux modules d'étude.
10. **`Catalog/Index.tsx`** : Filtres `search`/`category`, tableau matériel, téléchargement PDF (`catalog.datasheet`), lien externe, modale création/édition avec upload PDF et `specs_json` dynamique (`catalog.store`/`update`), archivage (`catalog.destroy`) ; permission `catalog.manage`.
11. **`Energy/Show.tsx`** : KPIs bilan, tableau appareils avec modale création/édition + sélecteur horaire 24 h (5 presets), suppression appareil, exécution `energy.run`, courbe Recharts 24 h, `IssuePanel`, historique 10 versions ; permissions `buildings.update`, `studies.run`.
12. **`Solar/Show.tsx`** : 3 onglets (PV `solar.pv.run`, Batteries `solar.battery.run`, Compatibilité `solar.compatibility.run`), KPIs et `IssuePanel` par onglet (+ à ajouter : gating `studies.run`, onglet Régulateur MPPT/PWM).
13. **`ElectricalCalc/Show.tsx`** : Paramètres réseau/terre + `electrical.run`, tableau circuits + modale création/édition (`circuits.store`/`update`) + suppression, résultats prise de terre et équilibrage L1/L2/L3, `IssuePanel`.
14. **`Simulation/Show.tsx`** : Paramètres `24h`/`8760h`, `initial_soc_pct`, `has_grid_or_gen_backup`, lancement `simulation.run`, 6 KPIs, 2 graphiques Recharts (24 h + 12 mois), `IssuePanel`.
15. **`ElectricalEditor/Index.tsx`** : Liste schémas/plans du bâtiment, modale création (`diagrams.store`), ouverture éditeur (`diagrams.show`), archivage (`diagrams.destroy`) ; permission `diagrams.edit`.
16. **`ElectricalEditor/Show.tsx`** : Sélecteur de version (`?version=N`), bouton `Auto-générer unifilaire` (`diagrams.auto-generate`), composant `ElectricalEditor` (sauvegarde `diagrams.versions.store`, import plan `underlay`, import DXF, calibration 2 points, gaines multi-segments, exports SVG/DXF/PDF).
17. **`Quotations/Index.tsx`** : Liste devis USD/CDF, modale création avec `auto_populate_bom` (`quotations.store`), lien ouverture (`quotations.show`) ; permission `quotations.manage`.
18. **`Quotations/Show.tsx`** : KPIs HT/TVA/TTC USD & CDF, tableau lignes + suppression (`items.destroy`), formulaire ajout ligne (`items.store`), bouton `Importer BOM & métrés schémas` (`sync-diagram-bom`), formulaire paramètres financiers (`quotations.update`).
19. **`Reports/Index.tsx`** : Générateur PDF (projet, bâtiment, devis, type, 8 sections → `reports.generate`), liste rapports générés avec téléchargement (`reports.download`).
20. **`Admin/Index.tsx`** : 5 onglets (Organisation & Taux USD/CDF, Utilisateurs & RBAC, Profils normatifs IEC, Journal d'activité, Sauvegardes MySQL ZIP + SHA-256).

---

## 3. Matrice d'écarts par rapport à l'architecture fonctionnelle cible

| Module cible | Existant | Manquant / À créer |
|---|---|---|
| **Module A — Projets** | CRUD, client, norme, bâtiments | **Duplication**, **Archivage/Restauration** explicite, **Variantes & comparaison**, **Historique global des calculs**, **Visibilité privé/partagé**, **Export Excel/CSV** |
| **Module B — Besoins énergétiques** | Appareils, 24 h, P installée/appelée/pointe, Wh/kWh jour/mois/an | Tension (`voltage_v`), courant (`current_a`), jours d'utilisation/semaine, facteur de simultanéité exposé en UI, répartition visuelle par catégorie, comparaison de scénarios |
| **Module C — Dimensionnement solaire** | Champ PV, Batteries/BMS, Compatibilité strings/onduleur | **Moteur & UI Régulateur de charge (MPPT / PWM)**, sélection/vérification onduleur dédiée, formules & hypothèses détaillées |
| **Module D — Calculs électriques** | Circuits bâtiment, terre, équilibrage | **Module de calculateurs électriques indépendants** (sans projet) : DC (Loi d'Ohm, P/E, série/parallèle, chute U, section, protections, Icc), AC 1~ (P/S/Q/cos φ, I, chute U, câbles, protections), AC 3~ (puissances, I ligne, équilibrage, câbles), Installations (éclairage, prises, circuits spécialisés, tableaux, terre, DDR, surintensités, parafoudres) |
| **Module E — Schémas électriques** | 5 modes, 20 symboles, 2 règles netlist, SVG/DXF/PDF | **10 familles de schémas**, bibliothèque enrichie (relais, contacts puissance/aux, AU, SPD AC, barrette PE, ports PE, moteur 1~, disjoncteur DC, boîte jonction), **7+ règles de vérification** (polarité, tensions, courants, protections manquantes, nœuds flottants, cohérence calculs↔schémas), **export PNG**, duplication |
| **Transversal — Design & Rapports** | UI Tailwind générique, PDF Dompdf | **`docs/DESIGN.md`**, **`/style-guide`**, tokens `--brand-*`, pagination UI, RBAC UI complet, formules dans PDF, **Export Excel/CSV** |
