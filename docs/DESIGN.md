# Design System — SolarCalc « Planche Vive »

> Source de vérité d'implémentation à partir de la v2 (refonte 2026-12). L'identité précédente « Atelier Héliotechnique » est archivée dans [`DESIGN-v1-atelier-heliotechnique.md`](DESIGN-v1-atelier-heliotechnique.md).
> Statut : **appliqué à toute l'application** (G2 validé, prototype G3 validé le 2026-12-20).

## 0. Profil technique (Stack Discovery — 2026-12-20)

| Élément | Valeur | Preuves |
|---|---|---|
| Back-end | Laravel 13.44 (PHP 8.3) | `composer.json`, `artisan`, `app/` |
| Rendu | Inertia 3.8 (serveur) + @inertiajs/react 3.11 | `composer.json`, `package.json`, `resources/js/app.tsx` |
| UI | React 19.3 + TypeScript | `package.json`, `resources/js/pages/**/*.tsx` |
| Styles | Tailwind 4.3 (`@theme inline`, `--color-*: initial`) | `package.json`, `resources/css/app.css` |
| Build | Vite 8 | `vite.config.ts` |
| Graphiques | Recharts | `package.json`, `components/domain/*` |
| Adaptateurs | `laravel-inertia`, `react-next`, `styling/tailwind` | — |

Confiance : moyenne (détection outillée + lecture des fichiers).

## 1. Contexte produit

Web app de dimensionnement solaire hors réseau et hybride (bilan, PV, batteries, onduleur, compatibilité, schémas IEC, simulation, rentabilité) avec un volet commercial (clients, devis USD/CDF, cohérence devis ↔ étude, factures et acomptes, dimensionnement rapide). Utilisateurs : ingénieurs de bureau d'études (poste fixe, usage intensif) et commerciaux (téléphone ou tablette, extérieur, réseau variable), en RD Congo et Afrique centrale.

## 2. Objectifs UX

1. Montrer **le système dimensionné** (schéma, flux, cotations), pas seulement des tableaux.
2. Rendre l'**avancement de l'étude** visible en permanence (index du cartouche).
3. Séparer le **registre ingénieur** (Planche) du **registre client** (Papier), avec écran client = PDF.
4. Garantir la lisibilité **en plein soleil** (Plein jour) et des cibles tactiles ≥ 44 px.
5. Ne jamais transmettre un statut par la couleur seule (PASS / WARN / FAIL écrits).

## 3. Recherche et références (synthèse VIDR)

Voir [`VISUAL_RESEARCH.md`](VISUAL_RESEARCH.md), [`REFERENCE_LIBRARY.md`](REFERENCE_LIBRARY.md), [`CREATIVE_ANALYSIS.md`](CREATIVE_ANALYSIS.md). Principes retenus : séparation vente / ingénierie (REF-001, REF-002), profil 24 h et flux d'énergie (REF-006, REF-014), schéma comme interface (REF-009), densité réglable (REF-003), couleur jamais seule (REF-012), transitions de 100 à 250 ms (REF-013).

## 4. Direction artistique validée

**Planche Vive** = DIR-04 Planche Bleue + DIR-03 Salle de Contrôle + DIR-06 Rapport d'Énergie. Détail et ajustements de cooldown : [`DESIGN_DECISION.md`](DESIGN_DECISION.md).

## 5. Identité

Source unique : [`tokens.json`](tokens.json) (DTCG). Thème par défaut = **Papier** ; `[data-theme="dark"]` = **Planche**.

### Couleurs

| Rôle | Papier | Planche |
|---|---|---|
| Fond (`canvas`) | `#F7F4EC` | `#0A1F3D` |
| Surface / cartouche | `#FFFFFF` | `#0E2747` |
| Surface surélevée / enfoncée | `#FBF9F3` / `#EFEADC` | `#133158` / `#071629` |
| Texte / secondaire | `#13202E` / `#4C5A66` | `#EAF2FF` / `#9EC1EE` |
| Annotation (cotes, libellés mono) | `#0B2E59` | `#9EC1EE` |
| Bordure / filet fort | `#D8D1BF` / `#13202E` | `#1E4472` / `#EAF2FF` |
| Action primaire (texte) | `#0B2E59` (blanc) | `#FFB020` (`#071629`) |
| Surtitre éditorial | `#A84E14` | `#E8742B` |
| Succès / Alerte / Danger | `#2F6B1F` / `#8A5A00` / `#B42318` | `#9BE07A` / `#FFC857` / `#FF7B72` |
| **Énergie** PV / stockage / charges / conversion | `#C77700` / `#3F6A0E` / `#13202E` / `#B5381A` | `#FFB020` / `#A8E05F` / `#EAF2FF` / `#FF8A6B` |

34 contrôles de contraste réussis (texte ≥ 7:1, secondaires et statuts ≥ 4.5:1, séries graphiques ≥ 3:1), dans les deux thèmes.

### Typographie

- **Chivo** 400 / 500 / 700 / 800 : interface, titres, chiffres (`tabular-nums`).
- **Chivo Mono** 400 / 500 / 600 : libellés en capitales espacées, références, unités, statuts PASS / WARN.
- **Newsreader** 400 + italique : registre Papier uniquement (titres de proposition, chapeau, montants client).
- Échelle : 11 / 13 / 15 / 18 / 24 / 32 px ; chiffres de cartouche 36 px ; titre éditorial 52 px.

### Formes et surfaces

- Rayon `4 px` (contrôles, panneaux) ; `0 px` pour la planche et le cartouche ; pilule réservée aux compteurs.
- Séparation par **filets** (1 px ; 1,5 px pour le filet de planche) ; une seule ombre, réservée aux overlays.
- **Trame de planche 20 px** (`--color-grid`) sur les zones de schéma et de profil, jamais sous un formulaire.

### Iconographie et médias

- **Carbon Icons** (`@carbon/icons-react`, 16 / 20 px), remplace `lucide-react` (dépendance à valider). Icônes rares : la navigation principale est textuelle.
- Symboles IEC existants (module CAD) réutilisés dans les schémas de principe.
- Zéro emoji.

### Signature

1. **Schéma de principe vivant** : PV → onduleur → stockage → TGBT, avec des flux en tirets qui défilent à la couleur de leur énergie.
2. **Cotations « installé ≥ requis »** : lignes de cote sous le schéma et dans les contrôles de cohérence.
3. **Cartouche de planche** : colonne droite pleine hauteur avec projet, index de l'étude (PASS / WARN / FAIL), chiffres clés, révision du run et devis en pied.

## 6. Architecture UX

- **En-tête 56 px** : marque, *Tableau de bord*, menus *Études* (Projets & bâtiments, Dimensionnement rapide, Calculateurs, Schémas), *Ventes* (Clients, Devis, Factures), *Ressources* (Catalogue, Rapports), *Administration* (RBAC) ; à droite : recherche Ctrl K, bascule Plein jour, compte.
- **Pages projet / bâtiment / étude** : zone de travail + cartouche 288 px. Les onglets d'étude (1 Bilan … 6 Schéma) remplacent la `ProjectContextBar` actuelle, sans changer aucune route.
- **Listes** (clients, projets, catalogue, devis, factures) : pleine largeur, tableau dense (32 px) avec option confortable (44 px).
- **Vue client** : chaque devis ou projet a un bouton « Vue client » qui bascule en registre Papier (Newsreader). Le PDF reprend la même grille.
- **Mobile < 768 px** : barre d'onglets en bas (Accueil, Rapide, Projets, Devis, Plus) ; le cartouche devient un bandeau résumé repliable en haut de page.
- **Canevas de l'éditeur de schémas** : il reste fond papier dans les deux thèmes (fidélité PDF/SVG).

## 7. Composants et états

Les primitives existantes (`components/ui/Primitives.tsx`) sont conservées avec la même API et restylées : Card, Badge, Button, InputField, SelectField, TextareaField, CheckboxField, Modal, ConfirmDialog, KpiCard, Pagination, EmptyState, AlertBanner. Composants à ajouter :
- `AppHeader` (menus, Ctrl K, bascule de thème) et `MobileTabBar` ;
- `Cartouche` (projet, index d'étude, chiffres, révision, devis) ;
- `StatusMark` (PASS / WARN / FAIL / — en mono + forme) ;
- `DimensionLine` (cotation installé / requis) ;
- `EnergyFlow` (schéma de principe SVG animé à partir des runs) ;
- `LoadProfileChart` (Recharts, couleurs énergie) ;
- `EditorialHeader` (surtitre, titre Newsreader, chapeau, pour le registre Papier) ;
- `CommandPalette` (Ctrl K : navigation et actions existantes uniquement).

États obligatoires : hover, focus-visible (anneau 2 px `focus-ring`), active, disabled, loading, vide, erreur, succès.

## 8. Motion

- Interface : 120 ms (`fast`) et 200 ms (`base`), courbe `cubic-bezier(0.2, 0, 0, 1)`.
- Schéma : tracé de 600 ms à l'ouverture ; flux en boucle de 1 400 ms.
- `prefers-reduced-motion` : flux figés (tirets statiques) et aucun tracé.

## 9. Responsive et résilience

Largeurs testées : 360, 390, 768, 1024, 1280, 1440 px. Polices auto-hébergées (@fontsource) avec `font-display: swap`, sous-ensemble latin. Aucun appel à un CDN externe.

## 10. Accessibilité

WCAG 2.2 AA. Contrastes vérifiés par `build-tokens`. Statuts toujours écrits. Graphiques : légende textuelle et tableau de données accessible. Navigation clavier complète des menus et de la palette (Échap, flèches). Le thème choisi est respecté à l'impression (Papier forcé en `@media print`).

## 11. Exceptions autorisées

Aucune.

## 12. Décisions validées et mise en œuvre

Validées par l'utilisateur au jalon G2 (2026-12-20) :

1. Polices Chivo, Chivo Mono et Newsreader (`@fontsource`). Outfit, Public Sans et JetBrains Mono sont retirées.
2. Icônes Carbon (`@carbon/icons-react`). `lucide-react` est retiré. Le module `resources/js/components/ui/icons.ts` réexporte les icônes Carbon sous les anciens noms, pour que les imports des pages restent stables ; toute nouvelle icône s'importe depuis ce module.
3. Thème par défaut selon le rôle : Planche pour super_admin, admin et engineer ; Papier pour technician et viewer (il n'existe pas de rôle commercial). Le choix manuel est mémorisé dans le navigateur (`sc-theme`).

Composants de la refonte :

- `components/domain/Planche.tsx` : marques d'état, cartouche, index d'étude, cotation installé ≥ requis, profil 24 h, schéma de principe (version empilée sous 768 px).
- `components/domain/ClientProposal.tsx` : registre Papier éditorial (en-tête Newsreader, investissement, vérifications), bouton « Vue client » sur les devis et les factures. Toujours rendu en clair (`.theme-paper`).
- `components/ui/BrandMark.tsx` : marque SolarCalc.
- Graphiques Recharts : couleurs lues dans les variables `--brand-energy-*`, elles suivent donc le thème.
- PDF (devis, factures, rapports) et éditeur de schémas : palette Papier.

Limites connues : l'onduleur n'est pas nommé sur le schéma, car le calcul de compatibilité n'enregistre pas l'identifiant du modèle testé.

## 13. Historique

- v1 (2026) : Atelier Héliotechnique (archivé).
- v2 (2026-12-20) : Planche Vive, validée et appliquée à toute l'application.
- 2026-12-26 : tableau de bord orienté action (devis en attente, encaissements, liste « À faire », facturé/encaissé). Séries comparées : `--brand-series-1` / `--brand-series-2` (`#2F6FB5` / `#C77700` en Papier, `#4F8FDB` / `#C98500` en Planche), contrôlées pour le daltonisme et le contraste.
- 2026-12-26 : tableau de bord, affaires réelles par défaut (démonstration à la demande : projet ou client marqué « démo »), chiffres cliquables vers la liste au même périmètre, avancement par projet (étude, devis, accord, facture, paiement), répartition par métier, période de 6 ou 12 mois.
