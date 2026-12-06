# SolarCalc — Spécification Fonctionnelle Cible (`FUNCTIONAL-SPECIFICATION.md`)

> Date : 2026-12-06  
> Référence d'audit : `docs/audit/FUNCTIONAL-INVENTORY.md`

---

## Module A — Gestion des projets
- **Cycle de vie complet** : créer, modifier, **dupliquer** (projet + bâtiments + appareils + circuits + derniers paramètres), **archiver / restaurer** (statut `archived` + `archived_at` distinct de la suppression définitive), filtrer actifs vs archivés.
- **Organisation & collaboration** : regroupement par Client et Bâtiment, visibilité `organization` (partagé équipe) ou `private` (usage personnel) + membres partagés optionnels (`project_members`), profil normatif versionné attaché.
- **Historique & Variantes** : consultation complète de l'historique immuable des `calculation_runs` par bâtiment et module ; création et **comparaison côte à côte de variantes de dimensionnement** (ex. Scénario Économique vs Autonomie 2 jours vs Hybride).
- **Exports** : Rapport PDF complet, Export tableur Excel/CSV (bilan énergétique, dimensionnement solaire, circuits électriques, devis).

## Module B — Étude des besoins énergétiques
- **Champs appareil** : désignation, catégorie, quantité, puissance nominale (W), **tension d'alimentation (V)**, **courant nominal (A)** (calculable ou saisi), facteur de puissance $\cos\varphi$, type de charge (`AC`/`DC`), durée quotidienne (h/j), **jours d'utilisation par semaine (1–7)**, facteur d'utilisation, facteur de simultanéité individuel, facteur/courant de démarrage, priorité (`critical`/`normal`/`deferrable`), profil horaire 24 h.
- **Sorties calculées** : puissance installée (W), puissance simultanée active (W) & apparente (VA), puissance maximale appelée / pointe démarrage (W), énergie quotidienne moyenne & jour actif (Wh, kWh), énergie mensuelle (kWh), énergie annuelle (kWh), part diurne/nocturne, **répartition par catégorie de charge** (W, Wh, %).
- **Scénarios** : possibilité de comparer des hypothèses (facteur de simultanéité global, scénarios/variantes de charge).

## Module C — Dimensionnement solaire photovoltaïque
- **Champ PV** : puissance nécessaire (Wc/kWc), nombre de panneaux, configuration série/parallèle ($N_s \times N_p$), $V_{oc}$ à $T_{min}$, $V_{mp}$ à $T_{cell,max}$ et $T_{min}$, $I_{sc}$ majoré (IEC 62548), $I_{mp}$, coefficients thermiques, surface & poids, contrôle toiture.
- **Batteries** : énergie utile & brute, autonomie (jours), DoD max, rendement aller-retour, dérating température, tension du parc, capacité (Ah), chimie/technologie, configuration série/parallèle, courants charge/décharge BMS, taux C.
- **Régulateur de charge (MPPT / PWM)** *(nouveau)* :
  - Choix technologie **MPPT** ou **PWM** avec règles de compatibilité spécifiques.
  - Vérification tension d'entrée max $V_{oc,froid} \le V_{in,max}$, plage MPPT, courant de sortie nominal $I_{out} = \frac{P_{PV} \cdot \eta_{reg}}{V_{bat}} \times k_{sec}$ (ou $I_{sc,total} \times 1,25$ en PWM), puissance PV admissible selon tension parc (12/24/48 V), compatibilité tension parc batterie, alerte perte de rendement PWM si $V_{mpp} \gg V_{bat}$.
- **Onduleur & Compatibilité** : puissance continue (W & VA), puissance de pointe démarrage, tension DC/AC, $\cos\varphi$, rendement, compatibilité strings/MPPT/BMS, limites et avertissements explicites.
- **Catalogue extensible** : fiches techniques PDF, source obligatoire, saisie manuelle, validation des specs pour les 7 catégories (incluant `mppt_controller`).

## Module D — Calculs électriques (Projet & Calculateurs indépendants)
Double mode d'accès : **(1) intégré à un bâtiment** (persisté en `calculation_runs`) et **(2) Calculateurs indépendants `/calculators`** accessibles immédiatement sans créer de projet.
- **Électricité DC** : Loi d'Ohm ($U, I, R$), puissance & énergie ($P, E$), association série/parallèle (résistances / sources), chute de tension DC, section conducteur, protections DC (calibre/fusible gPV/disjoncteur DC), courant de court-circuit DC simplifié lorsque $R_{int}$/source est fourni.
- **Électricité AC monophasée** : puissance active $P$, apparente $S$, réactive $Q$, facteur de puissance $\cos\varphi$, courant $I_b$, chute de tension (avec réactance $X$), section câble IEC 60364-5-52, calibre protection.
- **Électricité AC triphasée** : puissances $P, S, Q$, courant de ligne $I_b = \frac{P}{\sqrt{3} \cdot U \cdot \cos\varphi}$, équilibrage L1/L2/L3 + rééquilibrage LPT, chute de tension triphasée, section & protections.
- **Installations électriques spécialisées** : calculateurs dédiés pour éclairage, prises de courant, circuits spécialisés, tableaux électriques (puissance souscrite & foisonnement), alimentations/colonnes, mise à la terre ($R_t$, $U_c = R_t \cdot I_{\Delta n} \le U_L$), protection différentielle (type AC/A/F/B, sensibilité), protection surintensités ($I_b \le I_n \le I_z$), protection surtensions (SPD Type 1/2/3 selon niveau kéraunique / exposition).
- Toute sortie affiche explicitement le **profil normatif sélectionné**, les **hypothèses de pose** et les **limites de validité**.

## Module E — Conception des schémas électriques
- **10 familles supportées** : `pv_schematic` (PV), `dc_schematic` (DC), `ac_single_phase` (AC 1~), `ac_three_phase` (AC 3~), `panel_board` (Tableau électrique), `distribution` (Distribution), `control_circuit` (Commande), `protection` (Protection), `earthing` (Mise à la terre), `single_line` / `multi_line` (Unifilaire / Multifilaire) + `architectural_plan` (Plan d'implantation).
- **Éditeur graphique** : zone de dessin zoom/pan/grille magnétique, bibliothèque IEC complète (PV, batteries, onduleurs, régulateurs, disjoncteurs AC/DC, fusibles, sectionneurs, interrupteurs, contacteurs puissance+commande, relais auxiliaires, transformateurs, prises, lampes, moteurs 1~/3~, borniers, barres distribution & PE, conducteurs PE, terre, SPD AC/DC, arrêt d'urgence), conducteurs annotés, repères auto-numérotés, propriétés électriques, alignement, undo/redo fiable, sauvegarde versionnée, duplication de schéma et de nœud, exports **SVG / DXF / PDF / PNG**.
- **Vérification automatisée** : connexions orphelines, composants non raccordés, ports critiques libres, incompatibilités de domaine électrique, erreurs de polarité DC (`+`/`-`), incompatibilités de tension/courant lorsque renseignés, protections manquantes (PV sans fusible/sectionneur/SPD, batterie sans protection DC, AC sans disjoncteur/DDR, moteur sans relais thermique), doublons de repères, **cohérence calculs ↔ schémas** (PV kWc, batterie V/kWh, onduleur kW). Mention explicite qu'un schéma validé graphiquement ne vaut pas conformité réglementaire.

## Module F — Rapports & Exports
- **PDF professionnel** (Dompdf) : page de garde, infos projet/site/norme (version + limites), besoins énergétiques, hypothèses, **formules utilisées**, résultats détaillés, dimensionnement équipements, schémas électriques vectoriels, avertissements/erreurs, date et version moteur/étude.
- **Export Excel / Tableur** : export `.xls` (SpreadsheetML natif multi-onglets compatible Excel/LibreOffice sans dépendance lourde) et `.csv` UTF-8 BOM pour Projets/Études et Devis.
