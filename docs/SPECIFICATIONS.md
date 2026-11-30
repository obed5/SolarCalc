# SolarCalc — Spécifications Fonctionnelles

## 1. Vision & Principes Directeurs

**SolarCalc** est une application web professionnelle de dimensionnement photovoltaïque, de calculs électrotechniques, de conception de schémas électriques et d'établissement de devis/rapports techniques.

### Règles d'ingénierie non négociables
1. **Zéro donnée inventée** : aucune caractéristique d'équipement ou donnée d'irradiance (HSP, températures extrêmes) n'est inventée silencieusement. Les valeurs proviennent soit du catalogue sourcé, soit d'une saisie explicite documentée, soit d'un jeu de démonstration explicitement étiqueté (`is_demo = true`).
2. **Traçabilité des sources** : chaque équipement du catalogue enregistre sa source (`manufacturer`, `model`, `datasheet_reference`, `datasheet_url` ou fichier PDF joint, `verified_at`).
3. **Avertissement réglementaire systématique** : tout calcul, note de calcul ou rapport PDF affiche la mention :
   > *« Estimation d'aide au dimensionnement — Ne constitue pas une validation réglementaire. Doit être vérifiée et visée par un ingénieur électricien habilité conformément aux normes applicables localement. »*
4. **Gestion explicite des données manquantes et hypothèses** : le moteur de calcul ne masque jamais un champ manquant par une valeur cachée ; toute hypothèse par défaut est déclarée dans `assumptions[]`, toute absence critique est remontée dans `missing_data[]`, `warnings[]` ou `errors[]`.
5. **Normes configurables par pays** : les paramètres normatifs (chute de tension max DC/AC, températures de référence, coefficients de sécurité, tensions nominales, fréquences, références IEC 60364 / IEC 62548 / IEC 60909 / NF C 15-100) sont stockés dans des profils normatifs administrables.

---

## 2. Rôles, Permissions & Isolation Multi-Tenant (Module 1)

Les données métier sont cloisonnées par **Organisation** (`organization_id`).

### Matrice des 5 rôles

| Capacité | `super_admin` | `admin` | `engineer` | `technician` | `viewer` |
|---|:---:|:---:|:---:|:---:|:---:|
| Gérer toutes les organisations & sauvegardes système | ✅ | ❌ | ❌ | ❌ | ❌ |
| Gérer utilisateurs, rôles & paramètres de son organisation | ✅ | ✅ | ❌ | ❌ | ❌ |
| Administrer normes, taux USD/CDF & catalogue équipements | ✅ | ✅ | ✏️ Proposer / éditer | 👁️ Lire | 👁️ Lire |
| CRUD Clients, Projets & Bâtiments | ✅ | ✅ | ✅ | ✏️ Bâtiments / relevés | 👁️ Lire |
| Exécuter calculs (bilan, PV, batteries, compatibilité, électrique, simulation) | ✅ | ✅ | ✅ | ✅ | 👁️ Lire |
| Éditer schémas électriques & plans architecturaux | ✅ | ✅ | ✅ | ✅ | 👁️ Lire |
| Créer / éditer Devis & valider prix/marges | ✅ | ✅ | ✅ | 👁️ Lire | 👁️ Lire |
| Exporter Rapports PDF / SVG / DXF | ✅ | ✅ | ✅ | ✅ | ✅ |
| Consulter le journal d'activité | ✅ (global) | ✅ (org) | 👁️ (ses projets) | ❌ | ❌ |

---

## 3. Spécifications Détaillées des 16 Modules

### Module 1 — Authentification, Utilisateurs, Rôles & Organisations
- Inscription/création d'utilisateurs par administrateur, connexion sécurisée, réinitialisation mot de passe, gestion profil, déconnexion, limitation de tentatives (rate limiting).
- Attribution des rôles via RBAC, changement de rôle journalisé, désactivation de compte sans perte d'historique d'études.

### Module 2 — Clients, Projets & Bâtiments
- **Clients** : particulier, entreprise, institution, contact, adresse, email, téléphone, identifiant fiscal, notes.
- **Projets** : référence unique auto-générée (`SC-YYYY-XXXX`), client, localisation (pays, ville, latitude/longitude, altitude), profil normatif appliqué, données météo du site (HSP mensuel/annuel, $T_{min}$ ambiante, $T_{max}$ ambiante, source météo), statut (`draft`, `in_study`, `quoted`, `approved`, `archived`), responsable.
- **Bâtiments** : un projet contient **1 à N bâtiments**. Chaque bâtiment possède : type d'usage (résidentiel, commercial, industriel, médical, agricole), type de réseau (hors-réseau/off-grid, hybride, raccordé réseau/on-grid, secours), régime de neutre (`TT`, `TN-S`, `TN-C-S`, `IT`), alimentation (`monophasé 230V` ou `triphasé 400V`, fréquence 50/60 Hz), et ses propres études indépendantes (bilan, PV, batteries, onduleurs, compatibilité, calculs électriques, simulation, schémas, plans).

### Module 3 — Bilan Énergétique
- Saisie des récepteurs par bâtiment : nom, catégorie (éclairage, froid, informatique, moteur, HVAC, process), type de charge (`AC` ou `DC`), puissance unitaire (W), facteur de puissance ($\cos\varphi$), facteur de démarrage / pointe ($k_{start}$), quantité, durée d'utilisation quotidienne (h/j), facteur d'utilisation ($k_u$), facteur de simultanéité ($k_s$), priorité (critique / normale / délestable), profil horaire sur 24 h (tableau de 24 pondérations ou créneaux horaires).
- Calculs : puissance installée (W / VA), puissance appelée pondérée, puissance de pointe démarrage, consommation quotidienne (Wh/j, kWh/j), mensuelle (kWh/mois), annuelle (kWh/an), courbe de charge horaire 24 h, part jour/nuit.

### Module 4 — Dimensionnement Photovoltaïque
- Entrées : énergie cible (issue du bilan ou saisie), HSP (heures soleil plein/j) avec source documentée, Performance Ratio (`PR`) détaillé par composantes de pertes (température, salissure, ombrage, mismatch, câblage DC, rendement MPPT/onduleur, rendement batterie si applicable), orientation (azimut), inclinaison (tilt), facteur d'ombrage, surface disponible optionnelle ($m^2$), panneau choisi dans le catalogue.
- Sorties : puissance crête requise ($kWc$), nombre de panneaux, puissance crête installée réelle, surface occupée ($m^2$), poids estimé ($kg$), production journalière/mensuelle/annuelle estimée (kWh), taux de couverture, hypothèses et pertes détaillées.

### Module 5 — Dimensionnement Batteries
- Entrées : consommation journalière (ou consommation nocturne/secours), jours d'autonomie souhaités, tension nominale du parc (12V / 24V / 48V / HV), DoD maximal admissible, rendement aller-retour ($\eta_{bat}$), facteur de dégradation température/vieillissement, technologie (LFP, Li-ion, AGM, Gel, OPzV), modèle de batterie du catalogue (avec limites BMS : courant max charge/décharge, C-rate, tension min/max).
- Sorties : énergie brute requise (kWh), capacité requise (Ah), configuration série × parallèle ($N_s \times N_p$), capacité réelle installée (kWh & Ah), courant/puissance de charge et décharge nominal et max, autonomie réelle calculée, vérification limites BMS et C-rate.

### Module 6 — Onduleurs & Régulateurs
- Sélection d'un ou plusieurs onduleurs (mono/triphasé, hybride/off-grid/on-grid) ou architecture onduleur + régulateur MPPT séparé.
- Vérification : puissance continue (VA & W avec $\cos\varphi$), puissance de pointe (démarrage moteurs/charges inductives), nombre de trackers MPPT, plage de tension MPPT ($V_{mppt,min}$–$V_{mppt,max}$), tension DC maximale admissible ($V_{dc,max}$), courant max par MPPT ($I_{mppt,max}$) et courant de court-circuit admissible ($I_{sc,max}$), puissance PV maximale admissible ($P_{pv,max}$), compatibilité tension batterie.

### Module 7 — Catalogue Administrable
- Catégories : **Panneaux PV**, **Batteries**, **Onduleurs**, **Régulateurs MPPT**, **Câbles**, **Protections** (disjoncteurs AC/DC, fusibles gPV, parafoudres SPD, DDR/RCD, interrupteurs-sectionneurs), **Accessoires** (structures, coffrets, connecteurs MC4, chemins de câbles, piquets de terre).
- Attributs communs : fabricant, référence/modèle, catégorie, statut actif, `is_demo`, devise & prix unitaire de référence, fiche technique (URL + upload PDF), source de la donnée, spécifications techniques typées (`specs_json` validées par schéma strict par catégorie).
- Filtrage, recherche, duplication, archivage (soft-delete afin de ne jamais casser les études existantes).

### Module 8 — Moteur de Compatibilité
- Calcul de la topologie de strings ($N_{s}$ panneaux en série par string, $N_{p}$ strings en parallèle par MPPT) et validation complète :
  - $V_{oc}$ à température minimale cellule ($T_{min}$) $\le V_{dc,max}$ de l'onduleur/MPPT (erreur bloquante si dépassé).
  - $V_{mpp}$ à température maximale cellule ($T_{max}$) $\ge V_{mppt,min}$ et $V_{mpp}(T_{min}) \le V_{mppt,max}$.
  - Courant $I_{mpp,string} \times N_p \le I_{mppt,max}$ et $I_{sc,string} \times N_p \le I_{sc,max}$.
  - Ratio DC/AC ($P_{pv} / P_{ac}$) dans les bornes configurées.
  - Compatibilité batterie / onduleur / BMS : tension nominale, plage de tension charge/décharge, courant max de charge PV + AC vs courant max BMS, courant de décharge à pleine charge onduleur vs courant max BMS.
- Restitution structurée en 4 niveaux : **Erreurs critiques**, **Avertissements**, **Hypothèses**, **Données manquantes**.

### Module 9 — Simulation Énergétique Horaire
- Modes : **Journée type (24 h)** et **Annuelle (8 760 h)** à partir des profils horaires de charge et des profils d'irradiance mensuels/horaires (avec indication explicite de la méthode et de la source d'irradiance).
- Bilan pas-à-pas heure par heure : production PV, autoconsommation directe, excédent, charge batterie (bornée par puissance BMS & rendement), décharge batterie (bornée par DoD & puissance), SOC ($\%$), énergie écrêtée/surplus, énergie non satisfaite (ENS / déficit), appoint réseau ou groupe électrogène si hybride.
- Indicateurs agrégés : taux d'autoconsommation, taux d'autoproduction, autonomie effective, nombre d'heures de déficit, nombre de cycles équivalents batterie, courbes interactives.

### Module 10 & 11 — Conception Électrique & Éditeur de Schémas
- Types de schémas : **unifilaire**, **multifilaire**, **PV DC/AC**, **circuits de commande / moteurs**, **TGBT / tableaux divisionnaires**, **transformateur / groupe électrogène / inverseur de source**.
- Fonctions de l'éditeur : bibliothèque de symboles SVG normalisés IEC, glisser-déposer, connexions électriques réelles sur ports typés (L1/L2/L3/N/PE/PV+/PV-/BAT+/BAT-/CMD), routage orthogonal, grille magnétique, zoom/pan, rotation 90°, alignement/distribution, gestion des calques, annotations, cartouche technique, panneau de propriétés, numérotation automatique des repères (`Q1`, `KM1`, `F1`, `M1`, `PV1`), undo/redo, sauvegarde & historique de versions, export **SVG**, **PDF** et **DXF**.

### Module 12 — Plans Architecturaux
- Architecture intégrée dans le même moteur vectoriel (mode `architectural_plan`) :
  - Calques structurels : **murs** (épaisseur, longueur cotée en mètres), **pièces** (surface $m^2$, nom), **portes** et **fenêtres** (ancrées sur murs).
  - Calques électriques implantés : **prises**, **interrupteurs**, **luminaires**, **tableaux électriques**, **boîtes de dérivation**, **cheminements de gaines/câbles** avec métré automatique estimé de longueurs de câbles.

### Module 13 — Calculs Électriques
- Calculs documentés selon profil normatif (IEC 60364-5-52 / IEC 62548 / IEC 60909) :
  - Courant d'emploi $I_b$ (DC, AC monophasé, AC triphasé).
  - Sélection section normalisée ($1.5$ à $300\text{ mm}^2$, Cu / Al), ampacité de référence ($I_z$) avec facteurs de correction (température ambiante $k_T$, groupement $k_g$, mode de pose).
  - Chute de tension ($\Delta U$ en V et $\%$) avec résistivité à température de service et réactance linéique, comparée aux limites normatives (ex. DC PV $\le 1\text{–}3\%$, éclairage $\le 3\%$, force motrice $\le 5\%$).
  - Protections : calibre $I_n$ tel que $I_b \le I_n \le I_z$, vérification pouvoir de coupure vs $I_{cc}$ estimé, DDR, parafoudre, fusibles gPV si $\ge 3$ strings en parallèle.
  - Courant de court-circuit simplifié ($I_{cc,max}$ et $I_{cc,min}$) par méthode des impédances.
  - Mise à la terre : estimation résistance de prise de terre (piquet / boucle) selon résistivité du sol et vérification tension de contact limite ($U_L = 50\text{ V}$ AC ou $25\text{ V}$ selon local) et calibre DDR.
  - Équilibrage des phases (L1 / L2 / L3) : répartition des circuits monophasés, calcul du taux de déséquilibre et proposition de rééquilibrage.

### Module 14 — Devis (USD / CDF)
- Génération semi-automatique depuis la nomenclature (BOM) des études PV/batteries/onduleurs/câbles/protections + ajout libre de lignes (matériel, main-d'œuvre, transport, génie civil, mise en service).
- Calcul : sous-total matériel, main-d'œuvre, transport, marge commerciale configurable (globale ou par poste), remise, taxes (TVA configurable, ex. 16 % RDC), total HT & TTC.
- **Bi-devise USD / CDF** : saisie ou conversion instantanée avec taux de change configurable et figé sur le devis validé (`exchange_rate_usd_cdf`, `exchange_rate_date`).
- Statuts : `draft`, `sent`, `approved`, `rejected`, `expired` + versionnage.

### Module 15 — Rapports PDF
- Assemblage sélectif ou complet par projet/bâtiment :
  1. Page de garde + métadonnées projet/client/normes/avertissement réglementaire.
  2. Bilan énergétique et profil de charge.
  3. Dimensionnement PV, batteries, onduleurs et rapport de compatibilité.
  4. Simulation énergétique (synthèse & courbes SVG embarquées).
  5. Notes de calcul électriques (circuits, sections, $\Delta U$, protections, $I_{cc}$, terre, équilibrage).
  6. Schémas électriques et plans architecturaux (SVG vectoriel intégré).
  7. Nomenclature (BOM) et devis USD/CDF.
  8. Synthèse consolidée des **erreurs, avertissements, hypothèses, sources et données manquantes**.

### Module 16 — Administration
- Paramètres organisation (nom, logo, coordonnées, mentions légales, devis par défaut).
- Unités et préférences d'affichage (kWh/Wh, °C, mm², USD/CDF).
- Profils normatifs par pays (IEC International, RDC, Europe/NF C 15-100, personnalisés).
- Gestion des utilisateurs & rôles.
- Journal d'activité filtrable (qui a fait quoi, quand, sur quelle ressource, diff).
- Sauvegardes MySQL + fichiers (déclenchement manuel/planifié, liste des archives, téléchargement sécurisé `super_admin`, vérification d'intégrité SHA-256).
