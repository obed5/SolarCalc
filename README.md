# SolarCalc

Application web de dimensionnement solaire photovoltaïque et d'études électriques, du premier relevé chez le client jusqu'à la facture. Elle est développée pour Jawen Services et pensée pour les bureaux d'études et installateurs en RD Congo.

L'interface est en français, les devis sont en USD et en CDF, et les calculs suivent les normes IEC.

> **Avertissement.** SolarCalc est une aide au dimensionnement et ne constitue pas une validation réglementaire. Tout résultat et tout schéma doit être vérifié et visé par un ingénieur électricien habilité.

## Fonctionnalités

**Études**
- Dimensionnement rapide en 4 étapes, sans créer de client au préalable
- Bilan énergétique, avec une bibliothèque de 75 appareils courants
- Dimensionnement des panneaux, batteries, onduleurs et régulateurs, avec contrôle de compatibilité
- Simulation horaire sur 24 h ou une année complète (8 760 h)
- Calculs électriques : sections de câbles, chutes de tension, protections, courts-circuits, mise à la terre
- Analyse de rentabilité

**Schémas**
- Éditeur de schémas électriques et de plans d'implantation
- Exports SVG, PNG, DXF et PDF

**Vente**
- Clients, projets et variantes
- Devis en USD et CDF, avec taux de change figé, export PDF et Excel
- Factures, acomptes et suivi des paiements

**Gestion**
- Catalogue de matériel avec prix et fiches techniques
- Rapports PDF
- Cinq rôles : super administrateur, administrateur, ingénieur, technicien, lecteur
- Journal d'activité et sauvegardes MySQL

L'application n'invente aucune caractéristique de matériel : quand une fiche est incomplète, elle nomme les valeurs manquantes au lieu de les supposer.

## Technologies

| Partie | Outils |
|---|---|
| Serveur | PHP 8.3, Laravel 13, MySQL 8 |
| Interface | React 19, TypeScript, Inertia 3, Tailwind CSS 4, Vite 8 |
| Tests | PHPUnit, Vitest |

## Installation locale

Il faut PHP 8.3 ou plus, Composer, Node.js 22.12 ou plus et MySQL 8.

1. Récupérer le projet et ses dépendances :

   ```bash
   git clone https://github.com/obed5/SolarCalc.git
   cd SolarCalc
   composer install
   npm install
   ```

2. Créer la base de données :

   ```sql
   CREATE DATABASE solarcalc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

3. Copier la configuration, puis adapter les lignes `DB_*` du fichier `.env` :

   ```bash
   cp .env.example .env
   php artisan key:generate
   ```

4. Créer les tables, charger les données de démonstration et compiler l'interface :

   ```bash
   php artisan migrate --seed
   npm run build
   ```

5. Lancer l'application, puis ouvrir <http://127.0.0.1:8000> :

   ```bash
   php artisan serve
   ```

En mode démonstration, la page de connexion propose un accès direct pour chaque rôle. Le guide détaillé, avec Laragon sous Windows, est dans [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Mise en production

Les comptes de démonstration ont un mot de passe public. Dans le fichier `.env` du serveur, régler au minimum :

```env
APP_ENV=production
APP_DEBUG=false
SOLARCALC_DEMO_MODE=false
SOLARCALC_ALLOW_REGISTRATION=false
```

Puis préparer la base et créer le premier administrateur :

```bash
php artisan migrate --force
php artisan db:seed --force
php artisan app:create-admin
```

Pour charger le catalogue de matériel importé :

```bash
php artisan db:seed --class=AutoLubumbashiCatalogSeeder --force
```

La procédure complète (Nginx, HTTPS, sauvegardes) est dans [docs/DEPLOYMENT_VPS.md](docs/DEPLOYMENT_VPS.md).

## Tests

Les tests PHP utilisent une base MySQL séparée, nommée `solarcalc_test`, à créer au préalable.

```bash
php artisan test
npm test
npm run typecheck
```

## Documentation

- [Architecture technique](docs/TECHNICAL-ARCHITECTURE.md)
- [Moteur de calcul](docs/CALCULATION-ENGINE.md)
- [Normes et hypothèses](docs/STANDARDS-AND-ASSUMPTIONS.md)
- [Limites connues](docs/KNOWN-LIMITATIONS.md)
- [Éditeur électrique](docs/ELECTRICAL_EDITOR.md)

## Licence

Projet distribué sous [licence MIT](LICENSE).
