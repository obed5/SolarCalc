# Identité visuelle — SolarCalc

> Mode `design-unique` : **Mode B — Refonte** (validation autonome demandée par le commanditaire).  
> Vérifié sans doublon contre `directions-deja-utilisees.md` (distinct de *Projet X* et *JAWEN VIGIL*).

---

## Directions artistiques évaluées (3 propositions distinctes)

1. **Atelier Héliotechnique *(Retenue)*** — *Héliotechnique · Précis · Lumineux*. Fond papier technique chaud `#F5F4EF`, planches blanches `#FFFFFF`, encre bleu-nuit `#15222E`, action unique bleu pétrole `#0D5C75`, accent cuivre solaire `#C4680E`, polices `Outfit` + `Public Sans` + `JetBrains Mono`, rayon unique `6 px`, rail latéral nocturne `#16212A`, filet supérieur 3 px cuivre + cartouche de révision mono. **Justification métier** : lisibilité optimale en bureau d'études et sur tablette terrain en plein jour, séparation franche entre action primaire (pétrole) et grandeurs photovoltaïques (cuivre), contraste élevé sur tableaux denses de calculs IEC.
2. **Tableau de Poste Nocturne** — *Industriel · Contrasté · SCADA*. Fond anthracite bleuté `#0F1419`, surfaces `#17202A`, accent cyan `#22B8CF`, polices `Manrope` + `Fira Code`, rayon `2 px`, navigation haute. Écartée : moins lisible sur chantier en extérieur lumineux et pour impression/lecture de rapports.
3. **Cahier d'Ingénieur Éditorial** — *Sobre · Académique · Imprimable*. Fond ivoire `#FAF8F4`, encre charbon `#1C1B18`, accent bordeaux technique `#7A283B`, polices `Newsreader` + `Work Sans` + `IBM Plex Mono`, rayon `0 px`. Écartée : moins adaptée à la densité d'un éditeur CAO et aux tableaux multi-colonnes d'ingénierie.

---

## Direction artistique retenue
Nom : **Atelier Héliotechnique** — Ambiance (3 mots) : **Héliotechnique · Précis · Lumineux** — Références : cartouches de plans électrotechniques IEC, carnets de calcul papier technique, instrumentation de mesure solaire.

## Public et contexte
Utilisateurs : ingénieurs photovoltaïques, électrotechniciens, techniciens bureaux d'études, gestionnaires techniques (usage personnel et équipes multi-utilisateurs) — Appareils : desktop 1280–1440 px prioritaire (éditeur schémas, tableaux IEC), tablette 768–1024 px et smartphone 360–390 px (consultation terrain, calculateurs rapides, suivi projets) — Connexion : parfois instable ou lente (Afrique centrale / RDC) → **100 % polices locales `@fontsource`**, zéro dépendance CDN bloquant, bundles lazy-loadés — Contraintes métier : densité numérique élevée, hypothèses et alertes normatives immédiatement identifiables, bi-devise USD/CDF, format français strict.

## Couleurs
```css
--brand-bg: #F5F4EF;
--brand-surface: #FFFFFF;
--brand-surface-raised: #ECEAE2;
--brand-sidebar: #16212A;
--brand-sidebar-surface: #1F2E3A;
--brand-sidebar-border: #2B3D4C;
--brand-sidebar-text: #EAF0F4;
--brand-sidebar-muted: #9DB0BE;
--brand-border: #D6D3C8;
--brand-border-strong: #B8B4A6;
--brand-text: #15222E;
--brand-text-muted: #52606D;
--brand-primary: #0D5C75;
--brand-primary-hover: #094558;
--brand-primary-soft: #E5F1F5;
--brand-primary-contrast: #FFFFFF;
--brand-accent: #C4680E;
--brand-accent-soft: #FDF1E4;
--brand-success: #18794E;
--brand-success-soft: #E8F6EE;
--brand-warning: #A65A0A;
--brand-warning-soft: #FDF3E3;
--brand-danger: #B91C1C;
--brand-danger-soft: #FCEAEA;
--brand-info: #1D63B8;
--brand-info-soft: #EBF3FC;
```

## Typographie
- **Titres** : `Outfit`, graisses `600`, `700` (local `@fontsource/outfit`)
- **Texte & UI** : `Public Sans`, graisses `400`, `500`, `600` (local `@fontsource/public-sans`)
- **Chiffres, codes IEC, références, formules** : `JetBrains Mono`, graisses `400`, `500`, `600` (local `@fontsource/jetbrains-mono`) + `font-variant-numeric: tabular-nums`
- **Remplacement** : `system-ui, -apple-system, sans-serif` (texte/titres) ; `ui-monospace, Consolas, monospace` (mono)
- **Échelle** : `12 / 14 / 16 / 20 / 26 / 36 px` — hauteurs de ligne : `1.35` (titres), `1.5` (corps), `1.25` (tableaux & KPI). Interdiction des micro-textes illisibles `< 11 px` pour les données métier.

## Formes
- **Rayon principal unique** : `--brand-radius: 6px` (`rounded` par défaut ; `0 px` pour filets/séparateurs ; `9999px` uniquement pour pastilles de statut/indicateurs).
- **Bordures** : `1 px solid var(--brand-border)` nettes sur cartes, champs et tableaux ; `2 px` pour états focus / onglet actif / alerte critique.
- **Ombres** : aucune sur les cartes statiques (séparation par bordure et contraste de fond) ; **1 seul niveau** `--brand-shadow-overlay: 0 10px 28px -6px rgba(21, 34, 46, 0.16)` réservé aux modales et tiroirs.
- **Séparateurs** : filets horizontaux `1 px solid var(--brand-border)`.

## Densité et espacements
- **Densité** : normale-compacte (adaptée aux postes d'ingénierie).
- **Échelle** : multiples de `4 px` (`4, 8, 12, 16, 20, 24, 32 px`).

## Mise en page
- **Navigation** : rail latéral gauche fixe `256 px` en bleu-ardoise `#16212A` structuré en 3 groupes (*Études & Projets*, *Ingénierie & Outils* dont *Calculateurs indépendants*, *Gestion & Système* dont *Guide de style* en local et *Administration* filtré RBAC) + tiroir complet sur mobile incluant profil organisation et déconnexion.
- **Header** : barre haute sticky `bg-surface` avec **filet supérieur 3 px cuivre solaire `#C4680E`** (signature visuelle), fil d'Ariane / contexte Projet-Bâtiment, titre `Outfit`, cartouche version moteur `JetBrains Mono` et actions adaptatives (`flex-wrap`).
- **Contenu** : max-width fluide, grille responsive 12 colonnes, barre de contexte Projet/Bâtiment (`ProjectContextBar`) permettant de naviguer entre Énergie, Solaire, Électrique, Schémas, Simulation, Devis et Rapports sans quitter le bâtiment.
- **Tableaux** : en-tête `bg-surface-raised`, bordures horizontales fines, valeurs numériques et montants **alignés à droite en `tabular-nums`**, défilement horizontal propre sur mobile, **pagination réelle** sur toutes les listes paginées.
- **Formulaires** : labels visibles associés par `htmlFor`/`id`, astérisque obligatoire, erreurs sous champ avec **icône + texte** (jamais la couleur seule), aide contextuelle, états `disabled`/`loading`.
- **KPI** : cartes `KpiCard` à bordure gauche sémantique optionnelle, grand chiffre `JetBrains Mono` `tabular-nums`, unité explicite et sous-libellé d'hypothèse.
- **Graphiques** : Recharts utilisant strictement les couleurs des tokens (`#0D5C75`, `#C4680E`, `#18794E`, `#B91C1C`, grille `#D6D3C8`).
- **Mobile** : testé à `360`, `390`, `768`, `1024`, `1280`, `1440 px` ; panneaux repliables dans l'éditeur de schémas ; cibles tactiles ≥ 44 px sur actions principales.

## Iconographie
- **Bibliothèque unique** : `lucide-react` — taille standard `16 px` (`h-4 w-4`) dans les contrôles, `20 px` (`h-5 w-5`) dans les titres/navigation — épaisseur de trait `1.75`. Zéro emoji.

## Signature visuelle
- **Cartouche héliotechnique** présent sur chaque écran : **filet supérieur 3 px cuivre solaire (`#C4680E`)** sur l'en-tête principal + **cartouche de référence / version moteur en `JetBrains Mono`** + **trame millimétrée subtile (16 px)** sur les bandeaux d'études et l'écran d'authentification.

## Mode sombre
- Non (interface d'ingénierie diurne haute lisibilité + rail latéral sombre contrasté ; le canevas de schémas électriques reste fond blanc papier plan pour fidélité impression PDF/SVG).

## Interdits spécifiques au projet
- Polices `Inter`, `Roboto`, `Poppins`, `Space Grotesk`, `Arial`.
- Couleurs Tailwind brutes non mappées (`slate-*`, `indigo-*`, `amber-*`, `emerald-*`, `rose-*`, `sky-*`, `violet-*`) — verrouillées via `--color-*: initial;` dans `@theme inline`.
- `rounded-xl` / `rounded-2xl` + ombres diffuses sur les cartes statiques.
- `window.confirm()` / `window.prompt()` natifs à la place de modales accessibles.
- Nombres au format anglais (`12500.5`) ou slugs anglais (`single_line`, `draft`, `critical`) exposés à l'utilisateur francophone.

## Accessibilité
- **Contrastes vérifiés** : `#15222E` sur `#FFFFFF` (`15.8:1`), `#52606D` sur `#FFFFFF` (`6.1:1`), `#52606D` sur `#F5F4EF` (`5.5:1`), `#FFFFFF` sur `#0D5C75` (`7.2:1`), `#FFFFFF` sur `#B91C1C` (`6.4:1`), `#EAF0F4` sur `#16212A` (`13.9:1`), `#9DB0BE` sur `#16212A` (`7.1:1`). Tous ≥ 4.5:1 WCAG AA.
- **Focus** : anneau visible `2 px solid #0D5C75` avec `outline-offset: 2px` sur tout élément interactif clavier (`:focus-visible`).
- **Cibles tactiles** : minimum `36–44 px` de hauteur sur boutons/onglets, navigation clavier `Tab`/`Escape` sur toutes les modales et onglets (`role="tablist"`/`role="tab"`).
