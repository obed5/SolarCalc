# SolarCalc — Spécification de l'Éditeur de Schémas Électriques (`ELECTRICAL-SCHEMATICS.md`)

> Date : 2026-12-06  
> Module : `resources/js/modules/electrical-editor/`

---

## 1. Les 10 familles de schémas (+ plan architectural)

| Code `DiagramMode` | Famille | Usage principal |
|---|---|---|
| `pv_schematic` | Schéma photovoltaïque | Strings PV, boîtes de jonction, fusibles gPV, SPD DC, sectionneurs, MPPT, onduleur |
| `dc_schematic` | Schéma électrique DC | Distribution DC 12/24/48 V, batteries, BMS, fusibles/disjoncteurs DC, charges DC |
| `ac_single_phase` | Schéma AC monophasé | Alimentation 230 V 1~, DDR, disjoncteurs, éclairage, prises, charges 1~ |
| `ac_three_phase` | Schéma AC triphasé | Alimentation 400 V 3~+N+PE, TGBT, équilibrage L1/L2/L3, moteurs 3~ |
| `panel_board` | Schéma de tableau électrique | Organisation interne TGBT / TD, barres distribution, calibres, départs |
| `distribution` | Schéma de distribution | Architecture source → transformateur/groupe/ATS → TGBT → tableaux divisionnaires |
| `control_circuit` | Schéma de commande | Bobines contacteurs KM, relais KA, boutons marche/arrêt/AU, relais thermiques, voyants |
| `protection` | Schéma de protection | Chaîne amont/aval, sélectivité, DDR, parafoudres AC/DC |
| `earthing` | Schéma de mise à la terre | Schémas TT/TN/IT, piquets de terre, barrette de mesure, liaisons équipotentielles PE |
| `single_line` / `multi_line` | Unifilaire / Multifilaire | Représentation simplifiée (1 trait annoté) ou détaillée (conducteurs séparés L/N/PE/+/-) |
| `architectural_plan` | Plan d'implantation | Murs, pièces, ouvertures, fond PDF/Image/DXF, calibration échelle, métrés câbles |

---

## 2. Bibliothèque IEC enrichie (30+ symboles)

Chaque symbole déclare ses **ports typés** (`domain`: `DC | AC_1P | AC_3P | PE | CONTROL`, **`polarity`**: `'+' | '-' | 'L' | 'N' | 'PE' | 'COIL' | null`, **`role`**: `'source' | 'load' | 'protection' | 'switching' | 'conversion' | 'distribution' | 'earth'`) et ses **propriétés électriques typées** (`voltageV`, `currentA`, `powerW`, `rating`, etc.) :

- **PV & DC** : Champ/String PV (`PV+`, `PV-`, `PE`), Boîte de jonction DC (`pv_combiner`), Fusible gPV (`dc_fuse`), Disjoncteur DC (`dc_breaker`), Parafoudre DC (`dc_spd`), Sectionneur DC (`dc_isolator`), Régulateur MPPT/PWM (`mppt`), Parc Batteries/BMS (`battery` avec `BAT+`, `BAT-`, `PE`), Onduleur hybride (`inverter` avec `PV+`, `PV-`, `BAT+`, `BAT-`, `AC`, `PE`).
- **Sources & Transformation** : Réseau public (`grid_source`), Transformateur (`transformer` + `PE`), Groupe électrogène (`generator` + `PE`), Inverseur de sources ATS (`ats`).
- **Distribution & Protection AC** : Disjoncteur AC (`breaker`), Interrupteur différentiel DDR (`rcd`), Parafoudre AC (`ac_spd`), Sectionneur-fusible (`fuse_switch`), Jeu de barres TGBT (`busbar` + `PE`), Tableau divisionnaire (`sub_board` + `PE`), Bornier (`terminal_block`), Barrette de terre / Collecteur PE (`pe_busbar`), Compteur d'énergie (`meter`), Prise de terre (`earth`).
- **Commande & Charges** : Contacteur de puissance + bobine (`contactor` avec pôles puissance `L_IN`/`L_OUT` ET bobine `A1`/`A2`), Relais auxiliaire (`aux_relay`), Relais thermique (`thermal_relay`), Bouton-poussoir (`push_button`), Arrêt d'urgence (`emergency_stop`), Voyant lumineux (`indicator_lamp`), Moteur triphasé (`motor_3p` + `PE`), Moteur monophasé (`motor_1p` + `PE`).
- **Implantation architecturale** : Prise 2P+T, Interrupteur, Point lumineux, Tableau mural.

---

## 3. Moteur de vérifications électriques (`core/validation.ts`)

Les contrôles exécutés en temps réel distinguent **Erreurs** (`error`) et **Avertissements** (`warning`) :
1. `ORPHAN_WIRE` (erreur) : conducteur relié à un composant supprimé ou port introuvable.
2. `SELF_SHORT_CIRCUIT` (erreur) : court-circuit direct entre deux bornes de polarité opposée du même composant (ex. `PV+` ↔ `PV-`).
3. `ELECTRICAL_DOMAIN_MISMATCH` (erreur) : connexion inter-domaines incompatible (DC ↔ AC, PE ↔ Phase, etc.).
4. `DC_POLARITY_MISMATCH` (erreur) : inversion de polarité DC (`+` relié à `-` entre source et récepteur/batterie).
5. `VOLTAGE_MISMATCH` (erreur/alerte) : tensions nominales déclarées incompatibles (> 15 % d'écart) entre deux nœuds reliés dans le même domaine.
6. `CURRENT_RATING_EXCEEDED` (alerte) : courant déclaré d'une charge/source dépassant le calibre de la protection ou du câble raccordé.
7. `UNCONNECTED_NODE` (alerte) : composant posé sur le schéma sans aucune connexion.
8. `DUPLICATE_DESIGNATION` (alerte) : deux composants partagent le même repère (ex. deux `Q1`).
9. `MISSING_PV_PROTECTION` / `MISSING_BATTERY_PROTECTION` / `MISSING_AC_PROTECTION` (alerte) : source PV reliée directement à un onduleur/MPPT sans fusible/sectionneur/disjoncteur DC ; batterie reliée directement sans protection DC ; charge AC/moteur sans disjoncteur ou relais thermique.
10. `STUDY_CALC_MISMATCH` (alerte) : lorsque les dernières études du bâtiment (`pv_sizing`, `battery_sizing`, `compatibility`) sont présentes, vérifie la cohérence des puissances/tensions affichées sur le schéma (ex. kWc PV ou tension parc batteries divergents de > 10 %).

> **Avertissement obligatoire dans l'éditeur et les exports** : *« Les vérifications topologiques et électriques de SolarCalc constituent une aide à la conception. Un schéma sans alerte ne constitue pas une attestation de conformité normative (IEC 60364 / NF C 15-100 / IEC 62548). »*
