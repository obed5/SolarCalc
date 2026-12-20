# Recherche visuelle — Refonte UI de SolarCalc (VIDR Niveau 3)

Date : 2026-12-20 · Mode B (Refonte, nouvelle direction) · Périmètre : toute l'application.

## 1. Contexte de la recherche

- **Produit** : web app métier de dimensionnement solaire (bilan, PV, batteries, onduleur, compatibilité, schémas, simulation), avec un volet commercial (clients, devis, cohérence devis ↔ étude, factures et acomptes, rentabilité, dimensionnement rapide 4 étapes).
- **Utilisateurs** : ingénieurs de bureau d'études (usage intensif sur ordinateur) et commerciaux (tablette ou téléphone, souvent dehors, réseau variable) en RD Congo et Afrique centrale.
- **Contraintes** : montants en USD et CDF, chiffres longs, impression PDF, écrans bas de gamme, plein soleil, connexion instable. Règles métier intouchables (aucune caractéristique d'équipement inventée, hypothèses documentées).
- **Stack** : Laravel 13 + Inertia 3 + React 19 + Tailwind 4 ; design system actuel « Atelier Héliotechnique » (Outfit / Public Sans / JetBrains Mono, sidebar #16212A, cuivre #C4680E).

## 2. Domaines couverts

| Domaine | Requêtes et sources | Références |
|---|---|---|
| A. Web design | Pages produit des logiciels solaires | REF-001, REF-002, REF-009 |
| B. UI/UX & produit | Modes vente, propositions, outils clavier | REF-001, REF-002, REF-005, REF-015 |
| C. Identité & direction artistique | Marque comme système, refonte Linear | REF-010, REF-011 |
| D. Motion | Durées et courbes d'interface | REF-013 |
| E. Design systems | Tableaux denses, couleurs data-viz | REF-003, REF-004, REF-012 |
| F. Sectoriel | Monitoring solaire, solaire hors réseau, mobile money africain | REF-006, REF-007, REF-008, REF-014 |

Détail et URL : [`REFERENCE_LIBRARY.md`](REFERENCE_LIBRARY.md).

## 3. Constats

1. **Les logiciels solaires séparent l'ingénierie et la vente.** Aurora (Sales Mode) et OpenSolar (Swipe / Scroll / Quick Quote) ont un registre « récit pour le client » distinct de l'outil de conception. SolarCalc mélange aujourd'hui les deux dans la même fiche.
2. **Le graphique de référence du métier est le profil 24 h charge / production** (Enphase). SolarCalc le calcule déjà mais ne le met pas au centre.
3. **Le flux d'énergie et le schéma expliquent mieux qu'un tableau** (Enphase, HelioScope). SolarCalc possède déjà des schémas IEC (module CAD) peu exploités ailleurs.
4. **Le terrain africain impose la simplicité** (Wave, Sun King) : peu d'écrans, gros chiffres, mobile money natif, tolérance au hors ligne.
5. **Les outils SaaS 2026 réduisent le bruit du shell** (Linear) : bordures douces, navigation en retrait, moins d'icônes.
6. **Couleur jamais seule** (Atlassian) : chaque statut doit avoir un texte ou une forme.
7. **Densité réglable** (Carbon) : 32 px de ligne pour les listes techniques, 48 px pour le tactile.

## 4. Diagnostic de l'existant (Atelier Héliotechnique)

- Points forts : tokens sémantiques propres, primitives réutilisables, accessibilité correcte, cartouche de révision original.
- Faiblesses : shell sombre dominant qui pèse sur 25 pages ; hiérarchie faible entre KPI (murs de cartes) ; aucun registre client distinct ; mobile peu travaillé (formulaires serrés, cibles < 44 px par endroits) ; le profil 24 h et la cohérence devis ↔ étude ne sont pas mis en avant.

## 5. Limites

- Aucune capture de site tiers n'a été enregistrée ; les références sont citées par URL.
- Pas d'étude de design publique pour Sun King Kazi ni pour Schneider EcoStruxure.
- Les maquettes de directions sont des **images conceptuelles** produites en HTML/CSS avec des données fictives ; ce ne sont pas des captures de l'application.
