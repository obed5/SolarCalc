# Décision de direction — SolarCalc « Planche Vive »

- **Date** : 2026-12-20
- **Choix de l'utilisateur (Jalon G1)** : combinaison « 03 + 04 + 06 », lue comme **DIR-03 Salle de Contrôle + DIR-04 Planche Bleue + DIR-06 Rapport d'Énergie**. DIR-05 Terrain n'est pas retenue ; ses exigences terrain sont couvertes par le thème « Plein jour ».
- **Galerie source** : [`vidr-gallery.html`](vidr-gallery.html) · fiches : [`ARTISTIC_DIRECTIONS.md`](ARTISTIC_DIRECTIONS.md)

## Ce qui est pris à chaque direction

| Direction | Repris | Écarté |
|---|---|---|
| DIR-04 Planche Bleue | Fond cyanotype bleu nuit, trame 20 px, **schéma de principe vivant**, **cotations « installé ≥ requis »**, **cartouche** à droite, numéro de planche | Fond saturé #0B2E59 pour les longues saisies : il devient plus profond (#0A1F3D), avec des panneaux en élévation |
| DIR-03 Salle de Contrôle | **Flux d'énergie animés**, statuts **PASS / WARN** en mono, chiffres forts, police Chivo + Chivo Mono, action ambre | **Rail d'icônes + tiroir contextuel** et palette émeraude/cyan : trop proches d'Imperial Logistics (projet en cooldown) |
| DIR-06 Rapport d'Énergie | **Registre Papier** éditorial pour le client : titre Newsreader, chapeau, figures numérotées, écran = PDF | Vert forêt (remplacé par le bleu planche pour l'unité de marque) |

## Ajustements imposés par le cooldown

Le registre `directions-used.md` liste Imperial Logistics parmi les 3 derniers projets : rail 56 px, tiroir contextuel, control room sombre, #22C58B / #38BDF8. La synthèse :
- remplace la navigation rail + tiroir par une **barre haute à 4 menus** et un **cartouche de projet** à droite, qui porte l'index de l'étude ;
- remplace l'émeraude et le cyan par un **code énergie propre** : PV ambre, stockage citron vert, charges blanc glacier, conversion corail ;
- remplace le « cartouche de révision mono » de l'Atelier Héliotechnique (badge dans l'en-tête) par un **cartouche de planche pleine hauteur** (structure, et non plus pastille).

## Les trois registres

1. **Planche** (thème sombre, par défaut pour les rôles d'ingénierie) : études, schémas, calculateurs, catalogue, listes et administration.
2. **Papier** (thème clair éditorial) : présentation client d'un devis ou d'un projet, factures, rapports, PDF, impression.
3. **Plein jour** : le thème Papier appliqué à toute l'application par un bouton de l'en-tête. Le choix est mémorisé par utilisateur ; c'est le mode recommandé sur téléphone dehors.

## Prototype (Jalon G3 anticipé)

Images conceptuelles produites à partir des tokens réels (`docs/tokens.json`) :
- `vidr-assets/decision/decision-a-planche.png` : poste d'ingénierie, thème Planche
- `vidr-assets/decision/decision-b-papier.png` : présentation client, thème Papier
- `vidr-assets/decision/decision-c-mobile.png` : dimensionnement rapide sur téléphone, Plein jour

Les maquettes contiennent des données fictives (projet, hypothèses de gasoil, norme affichée). En production, chaque valeur provient des runs de calcul ; aucune hypothèse n'est inventée.

## Risques

- Le thème sombre au soleil est compensé par Plein jour ; à tester sur un téléphone réel.
- Les schémas exigent des runs complets : un état vide « planche à compléter » est à concevoir.
- Le chapeau éditorial doit être généré uniquement à partir des sorties du moteur, avec des gabarits fixes.
- Les montants CDF longs doivent tenir dans le cartouche de 288 px : réduction typographique et retour à la ligne à vérifier.
