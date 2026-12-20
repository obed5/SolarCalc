# Directions artistiques — SolarCalc (VIDR Niveau 3)

10 directions, chacune avec une **Image conceptuelle** (maquette HTML/CSS capturée, données fictives : « Centre de santé Kasapa »). Galerie comparative : [`vidr-gallery.html`](vidr-gallery.html). Sources des maquettes : `docs/vidr-assets/mockups/build-mockups.mjs`.

Cooldown respecté : aucune reprise des polices, palettes ou signatures de RentManager RDC v2, Imperial Logistics, ECCLESIA v2 ni de l Atelier Héliotechnique actuel ; ni Tabler, ni Phosphor, ni Remix ; Lucide non utilisé par défaut.

## DIR-01 — Courbe de Charge

![Fiche projet en noir et blanc avec KPI géants, histogramme noir et jaune, tableau des modules et panneau de cohérence](vidr-assets/directions/dir-01-courbe-de-charge.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Suisse typographique / table-first
- **Concept** : L'application se lit comme une note de calcul : grands chiffres noirs, filets, tableaux denses, un seul jaune solaire pour l'action et la production. Le chiffre est le héros, la décoration est nulle.
- **Palette** : `#FFFFFF` Fond · `#111111` Texte, filets, série « charge » · `#F2C200` Action primaire, série « production PV », alerte (avec contour) · `#666666` Texte secondaire · `#E5E5E5` Séparateurs de lignes
- **Typographie** : titres Schibsted Grotesk 800 ; texte Schibsted Grotesk 400/500 ; chiffres/libellés Martian Mono (libellés, références, unités)
- **Composition** : Navigation haute, contenu en deux colonnes 1fr / 330 px, bandeau de KPI séparé par filets, rayon 0 partout.
- **Navigation** : Barre horizontale avec soulignement jaune épais + palette ⌘K ; plus de barre latérale.
- **Composants** : Tableaux denses (lignes 32 px, chiffres tabulaires alignés à droite), bloc noir pour les montants, boutons rectangulaires jaunes, statuts = carré plein / carré contouré + texte.
- **Animations** : Quasi aucune : transitions de 120 ms sur couleur et soulignement ; barres qui montent une seule fois au premier rendu (désactivé si reduced-motion).
- **Avantages** : Très lisible et sérieux pour un bureau d'études ; Densité élevée sans fatigue ; Implémentation légère (peu d'ombres, peu de rayons) ; Impression et PDF quasi identiques à l'écran
- **Limites** : Froid pour un client final ; Le jaune sur blanc doit toujours être doublé de noir (contraste) ; Navigation haute limitée à ~8 entrées
- **Faisabilité** : Haute — Tokens + primitives existantes à restyler ; 2 polices @fontsource ; aucune nouvelle dépendance. La barre latérale d'AppLayout devient un header.
- **Références** : REF-003, REF-004, REF-010 — Des densités de tableau Carbon on garde la ligne 32 px et le tri accessible ; de Linear la navigation qui s'efface ; rien de leur style visuel n'est repris.

## DIR-02 — Harmattan

![Fiche projet sur fond sable avec arc solaire, cartes arrondies, histogramme indigo et aire orange](vidr-assets/directions/dir-02-harmattan.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Organique chaud / humaniste
- **Concept** : La chaleur de la saison sèche : sable, terre cuite et indigo nuit. Une course du soleil en arc résume la production du jour. Pensé pour rassurer un client et un commercial, sans perdre les chiffres.
- **Palette** : `#F3EBDD` Fond sable · `#E9DCC6` Barre latérale · `#FFF9F0` Surface carte · `#B4532A` Terre cuite : navigation active, marque · `#23264A` Indigo nuit : texte fort, action primaire, série charge · `#E0892F` Production solaire · `#2F5D3A` Succès (avec libellé)
- **Typographie** : titres Bricolage Grotesque 800 ; texte Literata 400/600 ; chiffres/libellés aucune (chiffres tabulaires de Literata)
- **Composition** : Barre latérale sable, grille 330 px + flexible, cartes à rayon 22 px, pastilles en pilule.
- **Navigation** : Barre latérale classique avec entrée active en pilule terre cuite ; icônes Iconoir.
- **Composants** : Arc solaire (jauge signature), cartes douces, pilules « Oui / À revoir », bouton pilule indigo, aire de production.
- **Animations** : Le soleil glisse sur l'arc jusqu'à la valeur (600 ms, ease-out) ; cartes qui apparaissent en fondu échelonné.
- **Avantages** : Identité forte, chaleureuse et locale ; Très bon support de vente face au client ; Serif de lecture agréable dans les rapports
- **Limites** : Moins dense : les tableaux longs (catalogue, admin) demandent une variante compacte ; Serif en corps d'interface : à valider sur écrans bas de gamme ; Rayons généreux = plus de place perdue
- **Faisabilité** : Haute — Restylage des primitives ; composant SVG d'arc à créer ; Iconoir (nouvelle dépendance légère) ou SVG maison.
- **Références** : REF-007, REF-006, REF-002 — De Wave la simplicité qui cache la complexité ; d'Enphase l'idée d'un résumé de production en un coup d'œil, retraduite en arc solaire plutôt qu'en flux.

## DIR-03 — Salle de Contrôle

![Interface sombre avec rail, liste de projets, KPI avec jauges, schéma de flux d'énergie et histogramme](vidr-assets/directions/dir-03-salle-de-controle.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Sombre instrumentation / SCADA
- **Concept** : Un poste de supervision : fond nuit, rail d'icônes, tiroir de projets, flux d'énergie animé, statuts PASS / WARN monospaces. Pour l'ingénieur qui enchaîne les études.
- **Palette** : `#0E1116` Fond · `#161B23` Panneaux · `#E6EAF0` Texte · `#FFB020` Ambre : PV, sélection, alerte · `#3DDC97` Batterie / succès · `#4CC9F0` Charges · `#FF5D5D` Erreur
- **Typographie** : titres Chivo 800 ; texte Chivo 400 ; chiffres/libellés Chivo Mono
- **Composition** : Rail 60 px + tiroir contextuel 250 px + contenu en panneaux ; tout est encadré.
- **Navigation** : Rail d'icônes (Carbon icons) + tiroir qui change selon le module (projets, étapes de l'étude).
- **Composants** : Panneaux bordés, jauges linéaires sous KPI, schéma de flux SVG, statuts monospaces, indicateur hors ligne / synchro.
- **Animations** : Tirets qui défilent sur les flux (désactivés si reduced-motion), jauges qui se remplissent.
- **Avantages** : Très efficace pour un usage intensif ; Le tiroir d'étapes rend le parcours d'étude évident ; Le flux d'énergie explique le système d'un coup d'œil
- **Limites** : Mode sombre peu lisible en plein soleil (terrain) ; Rapports et PDF doivent rester clairs : deux thèmes à maintenir ; Proche de l'ancienne piste « Tableau de Poste Nocturne » déjà écartée
- **Faisabilité** : Moyenne — Nouveau shell (rail + tiroir) dans AppLayout ; thème clair obligatoire pour l'impression ; @carbon/icons-react en dépendance.
- **Références** : REF-006, REF-012, REF-004 — Du graphe d'énergie Enphase on garde l'idée de nœuds reliés ; des tokens data-viz Atlassian la règle « jamais la couleur seule » (PASS/WARN écrits).

## DIR-04 — Planche Bleue

![Planche bleue avec schéma unifilaire, cotations, histogramme et cartouche de chiffres à droite](vidr-assets/directions/dir-04-planche-bleue.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Plan technique / cyanotype
- **Concept** : Chaque écran est une planche d'ingénieur : grille millimétrée, schéma de principe tracé, cotations et cartouche à droite qui porte les chiffres et le devis. L'application montre le système qu'elle dimensionne.
- **Palette** : `#0B2E59` Fond cyanotype · `#EAF2FF` Traits, texte, surface du cartouche final · `#9EC1EE` Annotations · `#7FB5FF` Production PV · `#FFC857` Alerte (à introduire, absente de la maquette)
- **Typographie** : titres Familjen Grotesk 700 ; texte Familjen Grotesk 400 ; chiffres/libellés Overpass Mono
- **Composition** : Feuille encadrée : zone de dessin + cartouche 290 px ; grille 20 px en fond.
- **Navigation** : Barre haute avec onglet encadré ; numérotation des planches comme sous-navigation (01 / 04).
- **Composants** : Schéma unifilaire vivant (réutilise les symboles IEC du module CAD), cotations, cartouche, statuts ✓ / △.
- **Animations** : Tracé progressif des traits (stroke-dashoffset) à l'ouverture ; sinon statique.
- **Avantages** : Signature unique et cohérente avec le module schémas électriques ; Rend visible ce qui est vendu ; Excellent pour les présentations techniques
- **Limites** : Fond foncé saturé : fatigue sur de longues saisies ; Le schéma exige des données complètes (sinon état vide à concevoir) ; Formulaires et tableaux à repenser en « planche claire »
- **Faisabilité** : Complexe — Génération du schéma par projet à partir des runs ; deux modes (planche sombre / saisie claire) ; aucune dépendance obligatoire.
- **Références** : REF-009, REF-012 — De HelioScope l'idée que l'outil de conception montre la géométrie réelle ; transposé en schéma électrique au lieu d'une carte.

## DIR-05 — Terrain

![Deux écrans mobiles : résultat du dimensionnement rapide avec boutons plus et moins, et vérification du devis avec acompte mobile money](vidr-assets/directions/dir-05-terrain.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Dimensionnement rapide + devis (mobile 360 px).*

- **Famille** : Mobile d'abord / haute lisibilité
- **Concept** : Conçu pour le commercial debout au soleil : contraste maximal, chiffres énormes, boutons ± de 52 px, barre d'onglets, encaissement mobile money en un geste. Le bureau hérite de cette clarté.
- **Palette** : `#FFFFFF` Fond · `#0A0A0A` Texte, bordures 2 px, blocs prix · `#00A35C` Action principale, succès · `#E08A00` Alerte (avec pictogramme) · `#E7ECE8` Fond hors appareil / bureau
- **Typographie** : titres Atkinson Hyperlegible Next 800 ; texte Atkinson Hyperlegible Next 400/600 ; chiffres/libellés Atkinson Hyperlegible Mono
- **Composition** : Colonne unique, cartes bordées 2 px, bouton d'action collé en bas ; sur bureau : colonne → grille 2–3 colonnes.
- **Navigation** : Barre d'onglets en bas (mobile) devenant une colonne d'icônes + libellés (bureau).
- **Composants** : Ajusteurs ±, sélecteur de moyen de paiement en segments, gros CTA, pastilles ✓ / ! avec texte.
- **Animations** : Retour tactile court (scale .98, 80 ms) ; aucune animation décorative.
- **Avantages** : Meilleure accessibilité (police conçue pour la basse vision) ; Taillé pour le terrain, la lumière forte et les téléphones modestes ; Prolonge naturellement le mode rapide 4 étapes
- **Limites** : Peu expressif côté marque ; Sur grand écran, risque d'aspect « agrandi » si la grille n'est pas soignée ; Densité faible pour le catalogue et l'administration
- **Faisabilité** : Haute — Refonte responsive de toutes les pages ; aucune dépendance ; police @fontsource. Le reste du bureau doit recevoir un mode « compact ».
- **Références** : REF-007, REF-008, REF-001 — De Wave et du Kazi de Sun King l'exigence terrain ; d'Aurora Sales Mode l'idée d'un mode vente sur tablette, en version téléphone et hors ligne.

## DIR-06 — Rapport d'Énergie

![Page éditoriale avec grand titre serif, chapeau, chiffres en serif, figure de production et colonne proposition](vidr-assets/directions/dir-06-rapport-energie.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Éditorial magazine
- **Concept** : Chaque étude devient un article : titre en serif, chapeau qui raconte le résultat, chiffres en grand corps, figure numérotée. Ce que voit l'ingénieur est déjà la proposition client.
- **Palette** : `#F7F4EC` Papier · `#1B2A21` Encre · `#1F3B2D` Vert forêt : action, série charge · `#E8742B` Orange : surtitres, production, alerte · `#D8D1BF` Filets
- **Typographie** : titres Newsreader 400 (italique pour l'accent) ; texte Figtree 400/500 ; chiffres/libellés aucune
- **Composition** : Marges larges (56 px), colonne de lecture + colonne latérale à filet, figures légendées.
- **Navigation** : Barre haute discrète alignée à droite ; navigation de section par ancre dans la page.
- **Composants** : Chapeau généré depuis les résultats, chiffres serif, citation de ROI, figures numérotées, bouton rectangulaire vert.
- **Animations** : Fondu de lecture à l'arrivée ; aucune sur les données.
- **Avantages** : Écran = PDF client : cohérence parfaite devis ↔ étude ; Très haut de gamme pour la vente ; Lisible par un non-technicien
- **Limites** : Peu adapté aux écrans de saisie et listes ; Le chapeau doit être généré sans inventer : texte basé uniquement sur les sorties du moteur ; Moins de données visibles d'un coup
- **Faisabilité** : Moyenne — Deux registres : éditorial (projet, devis, rapports) et outil (saisie, listes). Génération de phrases à partir des runs, sans dépendance.
- **Références** : REF-001, REF-002, REF-011 — Des propositions défilantes d'Aurora et OpenSolar on garde le récit continu ; de la marque Kraken la voix unifiée ; la mise en page vient de la presse, pas d'eux.

## DIR-07 — Lumen

![Interface claire en trois colonnes avec palette de commandes ouverte sur « convertir »](vidr-assets/directions/dir-07-lumen.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Minimal contemporain / outil clavier
- **Concept** : Un outil calme et rapide : navigation qui s'efface, liste + détail côte à côte, palette de commandes qui sait convertir un devis ou un montant. Le bleu n'est utilisé que pour la production et la sélection.
- **Palette** : `#FBFBFA` Fond · `#FFFFFF` Surface · `#18181B` Texte · `#2F5BFF` Production PV, sélection, focus · `#FFB800` Marque (point solaire), alerte · `#EEEEEC` Bordures douces
- **Typographie** : titres Onest 600 ; texte Onest 400/500 ; chiffres/libellés Geist Mono
- **Composition** : Trois volets : navigation 220 px, liste 330 px, détail flexible ; bordures 1 px très claires, rayon 10–14 px.
- **Navigation** : Barre latérale sobre + vue liste/détail + palette ⌘K (actions et calculs).
- **Composants** : Palette de commandes, lignes de liste sélectionnables, KPI en grille à filets internes, pastilles discrètes.
- **Animations** : Ouverture de palette 140 ms ; changement de détail en fondu croisé 100 ms.
- **Avantages** : Très rapide pour l'utilisateur expert ; Moderne et durable ; Liste + détail supprime beaucoup d'allers-retours
- **Limites** : Peu distinctif : proche des outils SaaS génériques ; Palette ⌘K peu découvrable pour des débutants ; Trois volets difficiles sous 1024 px
- **Faisabilité** : Moyenne — Palette de commandes à construire (cmdk ou maison) ; restructuration des pages Index en liste/détail.
- **Références** : REF-005, REF-004 — Du rafraîchissement Linear 2026 : bordures adoucies et navigation en retrait ; appliqué à un outil d'ingénierie et non copié.

## DIR-08 — Bento Solaire

![Grille bento avec tuile verte au soleil illustré, tuile jaune de prix, tuiles de KPI et graphique](vidr-assets/directions/dir-08-bento-solaire.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Grille bento / optimiste
- **Concept** : Une mosaïque de tuiles de tailles différentes, chacune répondant à une question (combien ? quand ? est-ce juste ?). Vert profond, jaune soleil, illustrations simples : l'énergie est une bonne nouvelle.
- **Palette** : `#FFF8EA` Fond crème · `#0F5132` Vert profond : marque, action, série charge · `#FFD23F` Jaune soleil : prix, illustration · `#FFB703` Production PV · `#10241A` Texte, tuile de contrôle · `#E6F4EA` Tuile secondaire
- **Typographie** : titres Syne 800 ; texte DM Sans 400/500 ; chiffres/libellés aucune
- **Composition** : Grille 6 colonnes, tuiles de rayon 26 px, tailles variables selon l'importance.
- **Navigation** : Pilules horizontales en haut ; pas de barre latérale.
- **Composants** : Tuiles bento, illustration solaire, coches rondes, pilules de navigation.
- **Animations** : Tuiles qui apparaissent en cascade ; soleil qui tourne lentement au survol.
- **Avantages** : Très accueillant, bon pour les tableaux de bord et la vente ; Hiérarchie claire par la taille des tuiles
- **Limites** : Tendance très répandue en 2024–2026 : risque de banalité ; Syne étirée peu lisible pour les chiffres longs (CDF) ; Ne s'applique pas bien aux formulaires et listes
- **Faisabilité** : Haute — Grille CSS ; aucune dépendance ; changement de police d'affichage à tester sur montants CDF.
- **Références** : REF-011, REF-002 — De la marque Kraken l'optimisme assumé ; d'OpenSolar le « Quick Quote » en une page ; traduit en tuiles.

## DIR-09 — Chantier

![Interface néo-brutale avec cadres noirs épais, ombres décalées, titres en capitales et boutons orange](vidr-assets/directions/dir-09-chantier-neo-brutal.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Néo-brutalisme
- **Concept** : Signalétique de chantier : bordures épaisses, ombres dures, jaune sécurité, étiquettes noires. Rien n'est caché, tout est cliquable et franc.
- **Palette** : `#FFF8E1` Fond · `#000000` Traits 3 px, ombres, texte · `#FFCE00` Jaune sécurité : sélection, production · `#FF5A1F` Action primaire · `#7CFF8A` Succès (avec « OK »)
- **Typographie** : titres Archivo Black ; texte Work Sans 400/500/700 ; chiffres/libellés Space Mono
- **Composition** : Blocs empilés avec ombre portée 6 px, titres en capitales, deux colonnes.
- **Navigation** : Barre haute encadrée, élément actif en bloc jaune.
- **Composants** : Étiquettes noires, boutons à ombre dure, puces OK / !! encadrées.
- **Animations** : Pression : l'ombre disparaît et le bloc se décale de 3 px.
- **Avantages** : Mémorable et très contrasté ; Affordances évidentes
- **Limites** : Fatigant sur des journées de saisie ; Image peu « bureau d'études » pour des clients institutionnels ; Effet de mode déjà daté
- **Faisabilité** : Haute — Purement CSS ; aucune dépendance.
- **Références** : REF-008 — Retient seulement l'esprit terrain du Kazi ; le langage brutal est une proposition originale.

## DIR-10 — Photon

![En-tête sombre avec titre, étapes en pilules, cartes KPI qui chevauchent l'en-tête et filet multicolore](vidr-assets/directions/dir-10-photon.png)

*Image conceptuelle — Maquette HTML/CSS capturée, Fiche projet (bureau 1280 px).*

- **Famille** : Produit premium / spectre
- **Concept** : Un en-tête nuit d'où « sortent » les cartes, souligné d'un filet spectral (orange → rose → violet → turquoise) qui code les quatre sous-systèmes : charge, PV, stockage, conversion. Les étapes de l'étude sont toujours visibles en pilules.
- **Palette** : `#101828` En-tête nuit, texte, action primaire · `#EEF1F6` Fond · `#FF9F1C` Spectre 1 : charge / étape en cours · `#FF4D6D` Spectre 2 : PV · `#8B5CF6` Spectre 3 : stockage · `#2DD4BF` Spectre 4 : conversion
- **Typographie** : titres Unbounded 600 ; texte Plus Jakarta Sans 400/500/600 ; chiffres/libellés aucune
- **Composition** : Bandeau sombre + cartes qui le chevauchent, grille 1.6fr / 1fr, rayon 16 px, ombres douces.
- **Navigation** : Barre haute dans le bandeau ; stepper d'étude en pilules à droite du titre.
- **Composants** : Cartes surélevées, stepper en pilules, coches carrées arrondies, barres en dégradé.
- **Animations** : Le filet spectral se remplit selon l'avancement de l'étude ; cartes qui montent de 8 px à l'arrivée.
- **Avantages** : Aspect premium et moderne ; Codage couleur des sous-systèmes réutilisable partout ; Stepper rend l'avancement explicite
- **Limites** : Dégradés et quatre teintes vives : risque décoratif ; Unbounded très large, à réserver aux titres ; Plus proche des codes SaaS génériques
- **Faisabilité** : Haute — Tokens + nouvel en-tête de page partagé ; aucune dépendance.
- **Références** : REF-012, REF-013, REF-001 — Des tokens data-viz Atlassian : une couleur par catégorie stable et jamais seule ; le reste est original.

## Recommandation

**DIR-01 Courbe de Charge comme base, enrichie de DIR-05 Terrain pour le mobile et de DIR-06 Rapport d Énergie pour les écrans client (fiche projet, devis, PDF).**

- Courbe de Charge sert le cœur de l outil (études, listes, catalogue, administration) avec la meilleure densité et le coût d implémentation le plus faible.
- Terrain apporte la lisibilité plein soleil et les cibles tactiles au dimensionnement rapide, aux devis et à l encaissement mobile money.
- Rapport d Énergie donne un registre « proposition client » cohérent entre l écran et le PDF, ce qui prolonge le travail de cohérence devis ↔ étude.

Alternative si la priorité est la vente : DIR-02 Harmattan, la plus distinctive et la plus chaleureuse.
