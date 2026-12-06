# SolarCalc — Audit de Sécurité (`SECURITY-AUDIT.md`)

> Date d'audit : 2026-12-06  
> Périmètre : Backend Laravel 13 (`routes/web.php`, `app/Domains/**`, `app/Http/**`, `app/Providers/**`, `config/*`, `database/migrations/*`, `database/seeders/*`), Frontend React 19 / Inertia 3, gestion des fichiers et sauvegardes MySQL 8.4.

---

## 1. Synthèse de la posture sécurité

SolarCalc dispose d'une base solide : authentification Fortify, RBAC 5 rôles (`spatie/laravel-permission`), isolation multi-tenant par `organization_id` vérifiée sur la majorité des Policies et des liaisons imbriquées (`{project}/{building}/{appliance|circuit|diagram}`), requêtes Eloquent paramétrées sans SQL brut (`DB::raw`/`whereRaw` absents), CSRF actif sur tout `web`, et stockage privé (`Storage::disk('local')`) pour les pièces jointes.

Toutefois, l'audit approfondi révèle **4 vulnérabilités critiques (P0)** et **8 faiblesses importantes (P1)** à corriger impérativement avant toute mise en production multi-utilisateurs.

---

## 2. Vulnérabilités critiques (P0)

### P0-1 — XSS stocké via upload de fond de plan SVG (`image/svg+xml`)
- **Preuve** :
  - `app/Domains/ElectricalDesign/Controllers/DiagramController.php:143` accepte `mimes:png,jpg,jpeg,webp,svg` (15 Mo max).
  - `app/Domains/ElectricalDesign/Services/DiagramService.php:117-123` enregistre le fichier brut sans assainissement.
  - `DiagramController.php:155-169` (`showUnderlay`) sert le fichier directement sur le même domaine applicatif avec `Content-Type: image/svg+xml`, **sans** `Content-Security-Policy: sandbox`, **sans** `X-Content-Type-Options: nosniff` et sans nettoyage des balises `<script>`, `<foreignObject>` ou gestionnaires `onload`/`onerror`.
- **Impact** : Exécution de JavaScript arbitraire dans la session authentifiée (y compris `admin` / `super_admin`) d'un utilisateur ouvrant l'URL du fond de plan.
- **Remédiation** :
  1. Rejeter `svg` côté `uploadUnderlay` (n'accepter que `png,jpg,jpeg,webp` — les plans PDF sont déjà rastérisés en PNG côté client par `pdfjs-dist` et les plans vectoriels CAO passent par l'import DXF), ou assainir strictement côté serveur.
  2. Ajouter systématiquement sur `showUnderlay` et `downloadDatasheet` les en-têtes `X-Content-Type-Options: nosniff` et `Content-Security-Policy: default-src 'none'; sandbox`.

### P0-2 — Exposition du mot de passe MySQL dans les arguments de processus & fuite `stderr`
- **Preuve** :
  - `app/Domains/Administration/Services/BackupService.php:56-58` passe `'--password='.$dbPass` dans le tableau d'arguments de `mysqldump`.
  - `BackupService.php:65,97` persiste `$process->getErrorOutput()` brut dans `backup_records.notes`, puis `AdminController.php:235` l'affiche dans le message flash utilisateur.
- **Impact** : Mot de passe SQL visible dans la table des processus OS (`ps` / WMI) et fuite potentielle de chemins système / identifiants dans l'interface.
- **Remédiation** :
  1. Passer le mot de passe via l'environnement du processus (`new Process($args, null, ['MYSQL_PWD' => $dbPass])`) et jamais en argument CLI.
  2. Écrire la sortie SQL directement via `--result-file=$tmpSqlPath` (évite également l'épuisement RAM PHP sur grosse base).
  3. Journaliser `stderr` en privé (`Log::error` sans mot de passe) et n'afficher qu'un message générique côté UI.

### P0-3 — Références inter-organisations (IDOR) sur `default_norm_profile_id` et `equipment_item_id`
- **Preuve** :
  - `app/Domains/Administration/Controllers/AdminController.php:74` : `'default_norm_profile_id' => ['nullable', 'integer', 'exists:norm_profiles,id']` n'exclut pas les profils privés d'autres organisations.
  - `app/Domains/Quotations/Controllers/QuotationController.php:120` : `'equipment_item_id' => ['nullable', 'integer', 'exists:equipment_items,id']` permet de rattacher un équipement privé d'une autre organisation à un devis.
- **Impact** : Fuite indirecte d'identifiants et rattachement de données inter-tenants.
- **Remédiation** : Restreindre les deux règles `Rule::exists(...)` aux enregistrements globaux (`organization_id IS NULL`) ou appartenant à l'organisation cible (`$user->organization_id` / `$quotation->organization_id`).

### P0-4 — Auto-inscription publique non protégée créant des organisations et comptes `admin`
- **Preuve** :
  - `config/fortify.php:165` active `Features::registration()`, tandis que `Features::emailVerification()` est commenté (`:167`).
  - `app/Actions/Fortify/CreateNewUser.php:27-68` crée automatiquement une nouvelle `Organization` et attribue le rôle `admin` sans vérification d'e-mail ni limitation de débit (`throttle`).
- **Impact** : Création illimitée de tenants/utilisateurs par des bots (spam, saturation base de données, abus de génération PDF).
- **Remédiation** : Ajouter un `RateLimiter` dédié sur l'inscription (`register`), rendre l'auto-inscription désactivable par variable d'environnement (`SOLARCALC_ALLOW_REGISTRATION=false` par défaut en déploiement privé/B2B) et activer la vérification e-mail en mode ouvert.

---

## 3. Faiblesses importantes (P1)

| ID | Problème | Preuve | Remédiation |
|---|---|---|---|
| **P1-1** | **Injection HTML dans les PDF Dompdf & en-tête `Content-Disposition`** | `ReportService.php:293` (`$project->city`, `$project->country` non échappés par `e()`); `DiagramService.php:180` (`$diagram->standard_code`, `$diagram->diagram_type` non échappés); `DiagramController.php:129-134` (`$filename` injecté dans `Content-Disposition` sans filtrage de guillemets/CR/LF). | Échapper tous les champs interpolés avec `e()` et nettoyer `$filename` via `preg_replace('/[^A-Za-z0-9_\-.]/', '_', ...)`. |
| **P1-2** | **2FA & Passkeys activés dans Fortify sans trait sur `User`** | `config/fortify.php:170-177` active `twoFactorAuthentication` et `passkeys`, mais `app/Models/User.php:17-20` n'utilise pas `TwoFactorAuthenticatable`. | Désactiver les fonctionnalités non branchées dans `config/fortify.php` ou ajouter le trait `TwoFactorAuthenticatable` + UI dédiée et tests. |
| **P1-3** | **Absence de rate limiting sur endpoints coûteux (CPU / disque)** | `routes/web.php:69,77,79,95,106` : aucune limite sur `/simulation/run` (8760h), `/reports/generate` (Dompdf), `/diagrams/*/export/pdf`, `/underlay` (15 Mo), `/admin/backups`. | Définir des `RateLimiter` nommés (`heavy-compute`, `pdf-exports`, `uploads`, `backups`) dans `AppServiceProvider` et appliquer `throttle:...`. |
| **P1-4** | **Granularité RBAC incomplète (`studies.view`, `diagrams.view`, `viewer` → PDF)** | `EnergyStudyController:32`, `SolarStudyController:35`, `ElectricalStudyController:33`, `SimulationController:29` vérifient `buildings.view` au lieu de `studies.view`; `DiagramController:32` vérifie `buildings.view` au lieu de `diagrams.view`; `RolePermissions:165` donne `reports.export` au `viewer`, lui permettant d'appeler `POST /reports/generate` (`ReportController:51`). | Vérifier `studies.view` et `diagrams.view` sur les contrôleurs concernés ; créer `ReportPolicy` ; séparer `reports.generate` (interdit au `viewer`) de `reports.export` (téléchargement seul). |
| **P1-5** | **Sondage d'existence inter-tenants avant autorisation (422 vs 403/404)** | `BuildingRequest.php:12-15,28-30` (`authorize()` retourne `true`, donc `Rule::unique` s'exécute avant `BuildingPolicy::create`); `SolarStudyController.php:65,135,194-195` et `ReportController.php:54-56` exécutent `exists:...` non scopé avant vérification d'organisation. | Autoriser en amont et scoper tous les `Rule::exists` / `Rule::unique` à l'organisation du projet. |
| **P1-6** | **Auto-rétrogradation admin & non-révocation des sessions sur reset mot de passe** | `AdminController.php:139-149` empêche la désactivation de soi-même mais autorise un admin à se rétrograder en `viewer` (risque de blocage de l'org) et ne supprime pas les sessions DB actives lors d'un changement de mot de passe ou d'une désactivation. | Bloquer la rétrogradation du dernier `admin` actif ; supprimer les entrées `sessions` de l'utilisateur lors d'une désactivation ou réinitialisation de mot de passe. |
| **P1-7** | **Fuites de contexte `super_admin`** | `SolarStudyController.php:37,79,144,201` et `QuotationController.php:79` filtrent le catalogue avec `$request->user()->organization_id` au lieu de `$project->organization_id` / `$quotation->organization_id`. | Toujours utiliser l'organisation propriétaire de la ressource (`$project->organization_id`, `$quotation->organization_id`). |
| **P1-8** | **Validation insuffisante des URLs de fiches techniques & notes de backup** | `EquipmentRequest.php:31` utilise `url` sans `:http,https` (permet `javascript:`/`ftp:`); `AdminController.php:227` lit `$request->input('notes')` sans validation ; `AdminController.php:197` manque `Rule::unique` sur `norm_profiles.code` (erreur SQL 500). | Passer à `url:http,https`, valider `notes` (`nullable|string|max:500`), ajouter `Rule::unique` scopé sur `norm_profiles.code`. |

---

## 4. Points de durcissement recommandés (P2)

- **Chiffrement & sécurisation cookies de session** : documenter et activer `SESSION_ENCRYPT=true` et `SESSION_SECURE_COOKIE=true` en production (`.env.example:32`, `config/session.php:50,172`).
- **Protection du `DatabaseSeeder` en production** : `database/seeders/DatabaseSeeder.php:16-17` exécute inconditionnellement `DemoOrganizationSeeder` (mot de passe en dur `SolarCalc2026!`) et `DemoCatalogSeeder`. Conditionner impérativement à `! app()->isProduction() && config('solarcalc.demo_mode')`.
- **Nettoyage des fichiers remplacés** : `EquipmentCatalogService.php:54-56` laisse l'ancien PDF sur disque lors d'un remplacement ; supprimer l'ancien fichier après persistance réussie.
- **Journal d'audit incomplet** : tracer les créations/modifications/suppressions d'appareils (`EnergyStudyController`), de circuits (`ElectricalStudyController`), de schémas (`DiagramController::destroy`) et de lignes de devis (`QuotationController`), avec diff avant/après dans `properties_json`.

---

## 5. Contrôles vérifiés sains

- **Injections SQL** : aucune requête SQL brute (`DB::raw`, `whereRaw`, `selectRaw`, `orderByRaw`) dans `app/`.
- **Mass Assignment** : tous les modèles définissent des `$fillable` explicites (aucun `$guarded = []`).
- **Escalade `super_admin`** : bloquée dans `AdminController::storeUser:91-93` et `updateUser:125-131` (vérifié par `Pack1PolishTest`).
- **Isolation des routes imbriquées** : les vérifications `$building->project_id === $project->id`, `$appliance->building_id === $building->id`, `$circuit->building_id === $building->id`, `$diagram->building_id === $building->id` et `$item->quotation_id === $quotation->id` sont présentes sur toutes les actions de sous-ressources.
- **CSRF** : actif globalement sur le groupe `web`, sans exception.
