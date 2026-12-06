# SolarCalc — Catalogue des Composants Partagés (`COMPONENTS.md`)

> Source de vérité des composants UI réutilisables (`resources/js/components/`). Tous respectent `docs/DESIGN.md` et sont démontrés en live sur `/style-guide`.

---

## 1. Primitives UI (`resources/js/components/ui/Primitives.tsx`)

| Composant | Rôle | Props clés | Variantes / États | Règles d'usage |
|---|---|---|---|---|
| **`Card`** | Conteneur de section | `className`, `padded`, `accentTop` | Défaut, filet cuivre supérieur (`accentTop`) | Bordure 1 px `--brand-border`, fond `--brand-surface`, rayon `6 px`, aucune ombre diffuse. |
| **`Badge`** | Pastille de statut / catégorie | `tone`, `icon`, `children` | `neutral`, `primary`, `accent`, `success`, `warning`, `danger`, `info` | Jamais de couleur seule : combiner avec libellé explicite (en français) ou icône. |
| **`DemoBadge`** | Marqueur données démo | — | `accent` + icône | Affiché dès que `is_demo === true`. |
| **`Button`** | Action cliquable | `variant`, `size`, `loading`, `disabled` | `primary`, `secondary`, `accent`, `danger`, `ghost` × `sm`, `md`, `lg` | Une seule couleur d'action dominante (`primary`) par écran ; état `loading` affiche spinner + désactive le clic. |
| **`InputField`** | Champ saisie accessible | `label`, `error`, `hint`, `unit`, `required` | Normal, `error` (icône + message + `aria-invalid`), `disabled` | Associe automatiquement `label` ↔ `input` via `useId()`. Affiche l'unité physique à droite si `unit` fourni. |
| **`TextareaField`** | Zone texte multiligne | `label`, `error`, `hint`, `required` | Normal, `error`, `disabled` | Même contrat d'accessibilité (`useId`, `aria-describedby`). |
| **`SelectField`** | Liste déroulante accessible | `label`, `error`, `hint`, `required` | Normal, `error`, `disabled` | Associe `htmlFor`/`id` et affiche erreur avec icône. |
| **`CheckboxField`** | Case à cocher accessible | `label`, `hint`, `error` | Coché, décoché, `disabled` | Cible cliquable large avec texte explicite. |
| **`Modal`** | Fenêtre modale accessible | `open`, `onClose`, `title`, `subtitle`, `maxWidth` | Tailles `max-w-md` à `max-w-4xl` | `role="dialog"`, `aria-modal="true"`, fermeture `Escape` et clic fond, bouton fermer avec `aria-label="Fermer"`. |
| **`ConfirmDialog`** | Confirmation d'action destructive | `open`, `onClose`, `onConfirm`, `title`, `message`, `confirmLabel`, `tone`, `loading` | `danger`, `warning`, `primary` | Remplace tous les `window.confirm()` du projet. |
| **`KpiCard`** | Carte d'indicateur technique | `label`, `value`, `unit`, `sublabel`, `tone`, `icon` | `neutral`, `primary`, `accent`, `success`, `warning`, `danger` | Valeur en `JetBrains Mono` `tabular-nums`, unité explicite, bordure gauche sémantique 3 px. |
| **`Tabs`** | Barre d'onglets accessible | `tabs`, `activeKey`, `onChange` | Onglet actif souligné `2 px primary` | Implémente `role="tablist"`, `role="tab"`, `aria-selected`, compteurs/badges optionnels. |
| **`Pagination`** | Navigation multi-pages Laravel | `paginated` (`Paginated<T>`) | Page courante, précédent/suivant, total | Utilisé sur les 5 listes paginées (`Clients`, `Projects`, `Catalog`, `Quotations`, `Reports`). |
| **`EmptyState`** | État vide guidé | `icon`, `title`, `description`, `action` | Standard | Toujours proposer une action claire ou une explication contextuelle. |
| **`AlertBanner`** | Bandeau feedback / hypothèse | `tone`, `title`, `children` | `success`, `warning`, `danger`, `info` | Icône + texte explicite, bordure gauche 3 px. |
| **`Skeleton`** | État chargement | `className` | Barre animée sobre | Utilisé pour les transitions / chargements asynchrones. |

---

## 2. Composants Métier (`resources/js/components/domain/`)

- **`IssuePanel.tsx`** : Restitue l'état complet d'un `CalculationRun` (statut en français, version, horodatage FR, version moteur, erreurs critiques, données manquantes, avertissements, hypothèses, et **tiroir dépliable des formules utilisées, conditions de validité et limites**).
- **`ProjectContextBar.tsx`** *(nouveau)* : Fil d'Ariane + barre d'onglets contextuels d'un bâtiment (`Vue bâtiment` → `Bilan énergie` → `Solaire & MPPT` → `Calculs IEC` → `Schémas CAO` → `Simulation`) + raccourcis `Devis` et `Rapports` du projet, avec pastilles de statut des calculs.

---

## 3. Helpers de formatage (`resources/js/lib/format.ts`)

- `formatNumber(value, decimals)` : séparateur de milliers espace fine, virgule décimale (`fr-FR`).
- `formatMoney(amount, currency)` : ex. `1 250,00 USD` ou `3 562 500 CDF` (jamais de conversion silencieuse).
- `formatDate(iso)` / `formatDateTime(iso)` : `JJ/MM/AAAA` et `JJ/MM/AAAA HH:mm`.
- Dictionnaires français exhaustifs : `PROJECT_STATUS_LABELS`, `QUOTATION_STATUS_LABELS`, `RUN_STATUS_LABELS`, `DIAGRAM_TYPE_LABELS`, `PRIORITY_LABELS`, `REPORT_TYPE_LABELS`, `EQUIPMENT_SPEC_LABELS`.
