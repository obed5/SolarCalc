# SolarCalc — Audit UX/UI et Accessibilité (`UX-AUDIT.md`)

> Date : 2026-12-06  
> Référentiel : Skill `design-unique` (Mode B — Refonte) + critères d'ergonomie pour logiciel d'ingénierie énergétique & WCAG 2.1 AA.

---

## 1. État du Design System actuel

| Critère | Constat actuel | Conformité `design-unique` |
|---|---|---|
| **`docs/DESIGN.md`** | Absent | ❌ Non conforme |
| **Page `/style-guide`** | Absente | ❌ Non conforme |
| **`docs/COMPONENTS.md`** | Absent | ❌ Non conforme |
| **Polices** | `Inter` + `JetBrains Mono` chargées via Google Fonts CDN (`app.blade.php:9`) | ❌ `Inter` est explicitement interdite ; dépendance CDN Google Fonts pénalise les connexions lentes |
| **Palette & Tokens** | Classes Tailwind par défaut (`slate-*`, `amber-*`, `emerald-*`, `rose-*`, `sky-*`, `violet-*`) ; `--color-brand-*` inutilisés ; 18+ couleurs hex codées en dur | ❌ Palette générique par défaut non verrouillée via `--color-*: initial` et `--brand-*` |
| **Signature visuelle** | Aucune signature distinctive propre à SolarCalc | ❌ Style SaaS générique |
| **Formes & rayons** | 6 rayons mélangés (`rounded` à `rounded-2xl`) + 6 niveaux d'ombre | ❌ Incohérent |
| **Bibliothèque d'icônes** | `lucide-react` unique, 0 emoji | ✅ Conforme |

---

## 2. Problèmes UX bloquants (P0)

1. **Pagination totalement absente sur les 5 listes paginées** (`Clients/Index`, `Projects/Index`, `Catalog/Index`, `Quotations/Index`, `Reports/Index`) : les enregistrements à partir de la page 2 sont inaccessibles malgré la pagination Laravel active.
2. **Contrôles RBAC manquants sur 5 écrans** : `Solar/Show`, `ElectricalCalc/Show`, `Simulation/Show`, `Quotations/Show` et `Reports/Index` affichent des boutons de mutation à des utilisateurs `viewer` (qui essuient ensuite un 403). `Admin/Index` expose aussi les formulaires Organisation/Taux sans gating et la sidebar affiche `Administration` à tous les rôles.
3. **Déconnexion impossible sur mobile** : le tiroir mobile (`AppLayout.tsx:159-174`) omet le bloc organisation et le bouton `Déconnexion`.
4. **Éditeur de schémas inutilisable sur tablette/mobile** : 528 px de panneaux latéraux fixes (`w-60` + `w-72`), événements souris uniquement, aucun raccourci clavier, aucun avertissement avant perte de modifications non enregistrées.
5. **Accessibilité critique (0 attribut `aria-*`)** :
   - `InputField` / `SelectField` (`Primitives.tsx:93-139`) sans `htmlFor`/`id`/`aria-invalid`/`aria-describedby`.
   - `Modal` (`Primitives.tsx:142-179`) sans `role="dialog"`, `aria-modal`, fermeture `Escape` ni `aria-label` sur le bouton fermer.
   - Boutons icône seuls sans `aria-label`.
   - Contrastes insuffisants sur `text-slate-400` sur fond clair (~2.5:1 < 4.5:1 WCAG AA).

---

## 3. Problèmes UX importants (P1)

1. **Parcours ingénierie fragmenté** :
   - Aucun fil d'Ariane ni barre de navigation contextuelle au sein d'un Projet/Bâtiment (l'utilisateur doit revenir sur `Buildings/Show` pour basculer d'Énergie → Solaire → Électrique → Schémas → Simulation).
   - `Buildings/Show` affiche 8 cartes marquées uniformément `Actif` sans indiquer le statut réel des études (non lancé / valide / alertes / erreurs) ; 3 cartes renvoient vers le même onglet 1 de `Solar/Show`.
   - Aucun raccourci depuis un projet vers ses Devis ou Rapports PDF.
2. **Absence de calculateurs autonomes (hors projet)** : impossible d'effectuer rapidement un calcul de loi d'Ohm, chute de tension, section de câble, courant triphasé, chaîne PV ou capacité batterie sans créer d'abord Client + Projet + Bâtiment.
3. **Visibilité des hypothèses, formules et alertes** :
   - Dans `ElectricalCalc/Show` et `Simulation/Show`, `IssuePanel` est relégué tout en bas de page.
   - Aucun indicateur « calcul obsolète » lorsqu'un appareil ou un circuit est modifié après le dernier `CalculationRun`.
   - Les formules utilisées ne sont pas consultables à côté des résultats.
4. **Bugs & incohérences de formulaires** :
   - `ElectricalCalc/Show.tsx:464` affiche `"Ajouter le circuit"` en mode édition.
   - `Energy/Show`, `ElectricalCalc/Show` et `Quotations/Show` suppriment appareils/circuits/lignes **sans confirmation**.
   - `ForgotPassword.tsx` n'affiche pas le message `status` de Fortify après envoi du lien.
   - `Catalog/Index.tsx:427` affiche les clés anglaises brutes (`temp_coeff_voc_pct`, `mppt_max_current_a`) comme libellés.
   - Des champs déclarés dans `useForm` ne sont pas rendus (`simultaneity_factor`, `grouping_circuits_count`, `discount_pct`, `notes`, `terms_text`, `altitude_m`, `description`).
   - 16 champs sur 17 dans `Solar/Show` et tous les champs dans `Quotations/Index`, `Quotations/Show`, `Reports/Index` ne rendent pas leurs erreurs de validation.
5. **Formatage numérique & langue incohérents** :
   - Points décimaux anglais (`12500.5 W`, `$1250.00`) au lieu du format français (`12 500,5 W`, `1 250,00 USD`, `3 562 500 CDF`, dates `JJ/MM/AAAA`).
   - Slugs anglais exposés dans les badges (`single_line`, `full_study`, `draft`, `critical`, `valid_with_warnings`, `completed`).
   - `tabular-nums` manquant sur certains tableaux et métriques de l'éditeur.

---

## 4. Priorités UX de la refonte

1. Concevoir une **identité visuelle d'ingénierie énergétique dédiée** (`docs/DESIGN.md`) avec polices locales `@fontsource`, tokens `--brand-*` Tailwind v4 stricts, signature visuelle constante et page `/style-guide`.
2. Construire des **composants partagés accessibles** (`DataTable`, `Pagination`, `ConfirmDialog`, `Tabs`, `KpiCard`, `EmptyState`, `AlertBanner`, `Breadcrumb`, `FormField` avec `useId`/`aria-*`, `lib/format.ts`).
3. Instaurer un **parcours d'étude guidé** (barre de contexte Projet/Bâtiment + indicateurs d'état réel des études) ET un espace **Calculateurs rapides indépendants** accessible directement depuis la navigation principale.
4. Moderniser l'**Éditeur de schémas électriques** (architecture découpée, panneaux repliables, raccourcis clavier, indicateur de modifications non enregistrées, vérifications enrichies).
