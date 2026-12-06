# SolarCalc — Synthèse d'Audit (`PROJECT-AUDIT.md`)

> Ce document synthétise l'audit complet réalisé le 2026-12-06. Les constats détaillés ligne par ligne sont répartis dans les 5 rapports spécialisés de `docs/audit/` :
> - [docs/audit/PROJECT-AUDIT.md](audit/PROJECT-AUDIT.md) — Synthèse architecture, piliers et plan priorisé
> - [docs/audit/FUNCTIONAL-INVENTORY.md](audit/FUNCTIONAL-INVENTORY.md) — Inventaire exhaustif des routes, 20 écrans et écarts fonctionnels
> - [docs/audit/TECHNICAL-DEBT.md](audit/TECHNICAL-DEBT.md) — Dette Backend/Frontend, N+1, monolithe éditeur et déficit de tests
> - [docs/audit/UX-AUDIT.md](audit/UX-AUDIT.md) — Design system, parcours utilisateur, responsive et accessibilité
> - [docs/audit/SECURITY-AUDIT.md](audit/SECURITY-AUDIT.md) — 4 vulnérabilités P0, 8 P1 et plan de durcissement

## Constats majeurs guidant la refonte v2.0

1. **Sécurité (P0)** : corriger le XSS SVG sur les fonds de plan, supprimer `--password=` des arguments `mysqldump` (passer par `MYSQL_PWD` + `--result-file`), scoper les `exists:` inter-organisations (`default_norm_profile_id`, `equipment_item_id`), sécuriser l'inscription publique et les en-têtes/échappements PDF.
2. **Design System (`design-unique` Mode B)** : remplacer `Inter` + palette Tailwind générique par une identité visuelle propre d'ingénierie énergétique consignée dans `docs/DESIGN.md`, tokens `--brand-*`, composants accessibles (`htmlFor`, `aria-*`, `ConfirmDialog`, `Pagination`), page `/style-guide`, et parcours Projet/Bâtiment guidé.
3. **Complétude Ingénierie** : ajouter le moteur **Régulateur de charge MPPT/PWM**, les **Calculateurs électriques indépendants (sans projet)** couvrant DC / AC 1~ / AC 3~ / Installations, la conversion d'unités, les formules documentées et limites sur chaque résultat, ainsi que l'enrichissement des appareils (tension, courant, jours d'utilisation/semaine).
4. **Projets & Exports** : ajouter duplication, archivage/restauration, variantes de dimensionnement comparables, visibilité privé/partagé, historique consultable des calculs, édition des lignes de devis (`PUT /quotations/{q}/items/{i}`) et exports **Excel/CSV** + **PDF enrichis**.
5. **Éditeur de schémas** : passer à 10 familles de schémas, enrichir la bibliothèque (ports PE, contacts puissance/auxiliaires, relais, arrêt d'urgence, SPD AC, barrette PE, moteur 1~, disjoncteur DC, boîte de jonction), étendre les contrôles de cohérence (polarité, tensions, courants, protections manquantes, nœuds flottants, cohérence calculs↔schémas), ajouter export PNG, duplication, lazy-loading `pdfjs-dist` et correction rotation DXF.
