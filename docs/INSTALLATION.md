# SolarCalc — Guide d'Installation Locale

> Stack : **Laravel 13 · PHP 8.3+ · React 19 · TypeScript · Inertia 3 · Tailwind CSS 4 · Vite 8 · MySQL 8.4**

---

## 1. Prérequis

- **PHP 8.3+** avec extensions : `bcmath`, `curl`, `dom`, `fileinfo`, `gd`, `intl`, `mbstring`, `openssl`, `pdo_mysql`, `xml`, `zip`
- **Composer 2.7+**
- **Node.js 22.12+ / 24+** & **npm 10+**
- **MySQL 8.0 / 8.4** (`InnoDB`, `utf8mb4_unicode_ci`)

---

## 2. Installation sous Windows (Laragon)

1. Démarrer **MySQL 8.4** dans Laragon (`127.0.0.1:3306`).
2. Créer les bases `solarcalc` et `solarcalc_test` :
   ```sql
   CREATE DATABASE IF NOT EXISTS solarcalc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE DATABASE IF NOT EXISTS solarcalc_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Cloner ou ouvrir le dossier `e:\LOGICIEL\SolarCalc` et installer les dépendances :
   ```powershell
   composer install
   npm install
   ```
4. Configurer `.env` à partir de `.env.example` :
   ```powershell
   Copy-Item .env.example .env
   php artisan key:generate
   ```
   Adapter si besoin dans `.env` :
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=solarcalc
   DB_USERNAME=root
   DB_PASSWORD=

   SOLARCALC_DEMO_MODE=true
   SOLARCALC_DEFAULT_USD_CDF=2850.00
   SOLARCALC_MYSQLDUMP_BINARY="C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysqldump.exe"
   ```
5. Exécuter les migrations et seeders (rôles RBAC, normes IEC, organisation & catalogue démo) :
   ```powershell
   php artisan migrate:fresh --seed
   ```
6. Compiler les assets et lancer le serveur de développement :
   ```powershell
   npm run build
   php artisan serve
   ```
   Ou pour le rechargement à chaud React/Vite en développement :
   ```powershell
   npm run dev
   # dans un second terminal :
   php artisan serve
   ```
   Ouvrir **http://127.0.0.1:8000**.

---

## 3. Comptes de Démonstration (Mode Local Uniquement)

> Mot de passe commun des comptes démo : **`SolarCalc2026!`**  
> ⚠️ En production, définir `SOLARCALC_DEMO_MODE=false` et ne **pas** exécuter `DemoOrganizationSeeder` ni `DemoCatalogSeeder`.

| Rôle | E-mail | Permissions principales |
|---|---|---|
| Super Administrateur | `superadmin@solarcalc.local` | Accès complet + sauvegardes MySQL |
| Administrateur | `admin@solarcalc.local` | Paramètres org, utilisateurs, normes, taux USD/CDF |
| Ingénieur | `ingenieur@solarcalc.local` | Projets, bâtiments, calculs, schémas, devis, rapports |
| Technicien | `technicien@solarcalc.local` | Bâtiments, calculs, schémas, consultation |
| Lecteur | `lecteur@solarcalc.local` | Lecture seule & export rapports PDF |

---

## 4. Exécution des Tests & Qualité

```powershell
# Tests Backend Unit (moteurs purs) + Feature (MySQL solarcalc_test)
php artisan test

# Tests Frontend Éditeur Électrique / DXF / Calibration (Vitest)
npm test

# Vérification stricte TypeScript
npm run typecheck

# Build production Vite 8
npm run build
```
