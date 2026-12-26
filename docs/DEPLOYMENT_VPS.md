# SolarCalc — Déploiement VPS & Exploitation Production

> Cible recommandée : **Ubuntu 24.04 LTS · Nginx · PHP 8.3-FPM · MySQL 8.4 · Supervisor · Certbot (HTTPS)**

---

## 1. Préparation du Serveur VPS

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx mysql-server php8.3-fpm php8.3-cli php8.3-mysql \
  php8.3-bcmath php8.3-curl php8.3-gd php8.3-intl php8.3-mbstring \
  php8.3-xml php8.3-zip unzip git supervisor certbot python3-certbot-nginx
```

Installer **Composer 2** et **Node.js 22/24 LTS** (pour le build Vite 8 lors du déploiement).

---

## 2. Configuration MySQL 8.4 Sécurisée

```sql
CREATE DATABASE solarcalc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'solarcalc_app'@'127.0.0.1' IDENTIFIED BY 'REMPLACER_PAR_MOT_DE_PASSE_FORT';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP ON solarcalc.* TO 'solarcalc_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

---

## 3. Variables d'Environnement Production (`.env`)

```env
APP_NAME=SolarCalc
APP_ENV=production
APP_KEY=base64:...
APP_DEBUG=false
APP_URL=https://solarcalc.votredomaine.com

APP_LOCALE=fr
APP_FALLBACK_LOCALE=en

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=solarcalc
DB_USERNAME=solarcalc_app
DB_PASSWORD=REMPLACER_PAR_MOT_DE_PASSE_FORT

SESSION_DRIVER=database
SESSION_SECURE_COOKIE=true
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax
QUEUE_CONNECTION=database
CACHE_STORE=database

SOLARCALC_DEMO_MODE=false
SOLARCALC_ALLOW_REGISTRATION=false
SOLARCALC_DEFAULT_USD_CDF=2850.00
SOLARCALC_MYSQLDUMP_BINARY=/usr/bin/mysqldump
```

---

## 4. Déploiement de l'Application

```bash
cd /var/www/solarcalc
composer install --no-dev --optimize-autoloader
npm ci && npm run build

php artisan migrate --force
# En production : seeder uniquement les rôles RBAC et normes système (sans données démo)
php artisan db:seed --class=RolePermissionSeeder --force
php artisan db:seed --class=NormProfileSeeder --force

# Premier administrateur et son entreprise (l'inscription publique est fermée)
php artisan app:create-admin

php artisan config:cache
php artisan route:cache
php artisan view:cache
sudo chown -R www-data:www-data storage bootstrap/cache
```

---

## 5. Configuration Nginx (HTTPS)

```nginx
server {
    listen 80;
    server_name solarcalc.votredomaine.com;
    root /var/www/solarcalc/public;
    index index.php;
    client_max_body_size 20M;

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        include fastcgi_params;
        fastcgi_read_timeout 120;
    }

    location ~ /\.(?!well-known).* {
        deny all;
    }
}
```

Activer TLS avec Let's Encrypt :
```bash
sudo certbot --nginx -d solarcalc.votredomaine.com
```

---

## 6. Worker Queue (Supervisor) & Planificateur (Cron)

`/etc/supervisor/conf.d/solarcalc-worker.conf` :
```ini
[program:solarcalc-worker]
process_name=%(program_name)s_%(process_num)02d
command=php /var/www/solarcalc/artisan queue:work --sleep=3 --tries=3 --max-time=3600
autostart=true
autorestart=true
user=www-data
numprocs=2
redirect_stderr=true
stdout_logfile=/var/www/solarcalc/storage/logs/worker.log
```

Cron (`sudo crontab -u www-data -e`) :
```cron
* * * * * cd /var/www/solarcalc && php artisan schedule:run >> /dev/null 2>&1
```

---

## 7. Stratégie de Sauvegarde & Restauration MySQL

### Sauvegarde
- Depuis l'interface **Administration → Sauvegardes MySQL** (`super_admin`), SolarCalc génère une archive `.zip` contenant un dump `--single-transaction` + empreinte **SHA-256** dans `storage/app/private/backups/`. L'archive contient aussi les fichiers importés (plans, fiches techniques, logo, rapports) dans `fichiers/`.
- **Automatique** : le cron du §6 lance `php artisan app:backup` chaque nuit à 01:30. Les sauvegardes automatiques de plus de `SOLARCALC_BACKUP_KEEP_DAYS` jours (30) sont supprimées, les 7 dernières réussies sont toujours gardées et les sauvegardes manuelles ne sont jamais supprimées.
- **Copie sur un autre disque** : renseigner `SOLARCALC_BACKUP_COPY_PATH` (disque monté ou partage) ; la copie est vérifiée par empreinte.
- **PC Windows** : `scripts/planifier-sauvegarde.ps1` crée la tâche planifiée.
- En complément, planifier une sauvegarde nocturne hors-site (S3 / Backblaze / serveur distant) par cron système :
  ```bash
  mysqldump --single-transaction --routines --triggers -u solarcalc_app -p solarcalc | gzip > /var/backups/solarcalc_$(date +%F).sql.gz
  ```

### Restauration testée
```bash
# Vérifier l'empreinte SHA-256 puis décompresser
sha256sum solarcalc_backup_YYYYMMDD_HHMMSS.zip
unzip solarcalc_backup_YYYYMMDD_HHMMSS.zip
mysql -u solarcalc_app -p solarcalc < solarcalc_YYYYMMDD_HHMMSS.sql
# Remettre les fichiers importés
cp -r fichiers/. storage/app/private/
```

---

## 8. Checklist Avant Mise en Production

- [ ] `APP_DEBUG=false`, `APP_ENV=production`, `SOLARCALC_DEMO_MODE=false`
- [ ] HTTPS actif + `SESSION_SECURE_COOKIE=true`
- [ ] Fichiers privés (`storage/app/private/datasheets`, `diagram-underlays`, `reports`, `backups`) **jamais** exposés sous `public/`
- [ ] Sauvegarde MySQL testée (dump + restauration sur base de staging)
- [ ] `composer audit` et `npm audit --omit=dev` vérifiés sans vulnérabilité critique
