# SolarCalc — Spécification Scientifique du Moteur de Calcul (`CALCULATION-ENGINE.md`)

> Date : 2026-12-06  
> Version moteur cible : **v2.1.0** (`App\Engine\Support\EngineVersion`)

---

## 1. Contrat de fiabilité scientifique

Chaque moteur sous `app/Engine/` est **100 % pur PHP** (zéro dépendance Laravel/Eloquent/HTTP/UI) et respecte les règles suivantes :
1. **Précision interne maximale** : tous les calculs intermédiaires utilisent des flottants IEEE-754 double précision sans arrondi prématuré ; l'arrondi n'intervient qu'à la construction des `outputs` présentés.
2. **Unités explicites & `UnitConverter`** : chaque grandeur est documentée dans `units` ; toute conversion passe par `App\Engine\Support\UnitConverter`.
3. **Formules documentées (`formulas`)** : chaque `EngineResult` inclut un tableau `formulas` précisant pour chaque formule clé : `code`, `name`, `expression`, `variables`, `validity_conditions`, `limits`, `standard_ref`.
4. **Absence de données fictives** : si une donnée d'entrée indispensable manque, le moteur retourne un diagnostic `missing_data` explicite (`incomplete_missing_data`) sans inventer de fiche technique.

---

## 2. Formules documentées par module

### 2.1 Bilan énergétique (`EnergyBalanceEngine`)
- Puissance installée : $P_{inst} = \sum_i (P_{nom,i} \cdot N_i)$ [W]
- Puissance active simultanée : $P_{appelée} = k_{s,global} \cdot \sum_i (P_{nom,i} \cdot N_i \cdot k_{u,i} \cdot k_{s,i})$ [W]
- Puissance apparente : $S_{appelée} = k_{s,global} \cdot \sum_i \frac{P_{nom,i} \cdot N_i \cdot k_{u,i} \cdot k_{s,i}}{\cos\varphi_i}$ [VA]
- Courant nominal indicatif appareil (si tension fournie et courant non saisi) : $I_i = \frac{P_{nom,i}}{U_i \cdot \cos\varphi_i}$ [A]
- Pointe de démarrage : $P_{pointe} = \max\left(P_{appelée} + \max_i(P_{nom,i} \cdot (k_{dem,i} - 1)),\; \max_{h \in [0..23]} P_h\right)$ [W]
- Énergie quotidienne (jour d'utilisation) : $E_{j,actif} = \sum_i (P_{nom,i} \cdot N_i \cdot t_i \cdot k_{u,i})$ [Wh/j]
- Énergie quotidienne moyenne pondérée sur la semaine : $E_{j,moy} = \sum_i \left(P_{nom,i} \cdot N_i \cdot t_i \cdot k_{u,i} \cdot \frac{j_{sem,i}}{7}\right)$ [Wh/j]
- Énergie mensuelle : $E_{mois} = E_{j,moy} \times \frac{365{,}25}{12} / 1000$ [kWh/mois] ; Annuelle : $E_{an} = E_{j,moy} \times 365 / 1000$ [kWh/an].
- **Limites** : suppose un profil hebdomadaire stationnaire sur l'année (hors saisonnalité climatique des charges HVAC).

### 2.2 Dimensionnement champ PV (`PvSizingEngine`)
- Performance Ratio composite : $PR = (1 - l_T)(1 - l_{sal})(1 - l_{omb})(1 - l_{mis})(1 - l_{DC}) \cdot \eta_{ond} \cdot \eta_{bat} \cdot f_{orient}$
- Puissance crête requise : $P_{PV,req} = \frac{E_{j} \cdot c_{couv}}{HSP \cdot PR}$ [Wc]
- Nombre de panneaux : $N_{pv} = \lceil P_{PV,req} / P_{panneau} \rceil$
- Production annuelle : $E_{an} = P_{inst} \cdot PR \cdot \sum_{m=1}^{12} HSP_m \cdot j_m$ si les 12 HSP mensuelles du site sont connues, sinon $P_{inst} \cdot PR \cdot HSP \cdot 365$. Elles n'influencent jamais $N_{pv}$, dimensionné sur la HSP retenue (mois le plus faible).
- Rentabilité (`FinancialAnalysisEngine`) : avec ces valeurs, l'énergie valorisée est limitée chaque mois à la consommation ; l'excédent n'est pas compté.
- **Limites** : modèle énergétique global à HSP moyenne ; une simulation 8 760 h horaire (module Simulation) ou un logiciel d'ombrage 3D reste nécessaire pour sites à masques complexes.

### 2.3 Dimensionnement batteries (`BatterySizingEngine`)
- Énergie utile requise : $E_{utile} = E_j \cdot f_{secours} \cdot J_{aut}$ [Wh]
- Énergie brute requise : $E_{brute} = \frac{E_{utile}}{DoD \cdot \eta_{RT} \cdot \eta_{ond} \cdot k_T}$ [Wh]
- $\eta_{RT}$ : rendement aller-retour de la fiche batterie ; absent, il est supposé (95 % en mode rapide) et l'hypothèse est signalée.
- Capacité parc : $C_{req} = \frac{E_{brute}}{U_{bus}}$ [Ah]
- Architecture : $N_{s} = \text{round}(U_{bus} / U_{module})$, $N_p = \lceil C_{req} / C_{module} \rceil$
- Contrôle BMS : $I_{dech,req} = \frac{P_{max}}{\eta_{ond} \cdot 0{,}90 \cdot U_{bus}} \le N_p \cdot I_{BMS,dech}$

### 2.4 Régulateur de charge MPPT / PWM (`ChargeControllerSizingEngine`) *(nouveau)*
- Tension à froid du string : $V_{oc,froid} = N_s \cdot V_{oc,STC} \cdot \left(1 + \frac{\beta_{Voc}}{100}(T_{min} - 25)\right)$ [V]
- Condition de sécurité absolue : $V_{oc,froid} \le V_{in,max,reg}$
- **En mode MPPT** :
  - Courant de sortie requis : $I_{out,MPPT} = \frac{P_{PV,champ} \cdot \eta_{reg}}{U_{bus,bat}} \cdot k_{sec}$ ($k_{sec} = 1{,}25$ par défaut ou selon norme) [A]
  - Contrôle fenêtre MPPT : $V_{mp,chaud} \ge V_{MPPT,min}$ et $V_{mp,chaud} > U_{bus,bat} + 5\text{ V}$ (démarrage abaisseur)
- **En mode PWM** :
  - Courant requis : $I_{out,PWM} = N_p \cdot I_{sc,panneau} \cdot k_{sec}$ ($k_{sec} = 1{,}25$, IEC 62548) [A]
  - Perte de désadaptation PWM : $\eta_{desadapt} \approx \frac{U_{bus,bat}}{V_{mp,string}}$ — avertissement critique si $V_{mp,string} > 1{,}6 \cdot U_{bus,bat}$ ou $V_{mp,string} < U_{bus,bat} + 2\text{ V}$.
- Nombre de régulateurs nécessaires : $N_{reg} = \max\left(\lceil I_{out} / I_{reg,max} \rceil,\; \lceil P_{PV} / P_{PV,max,reg} \rceil\right)$.

### 2.5 Calculs électriques autonomes & projet (`ElectricalCalculationEngine` & `StandaloneElectricalEngine`)
- **DC** :
  - Loi d'Ohm : $U = R \cdot I$, $P = U \cdot I = I^2 R = U^2 / R$, $E = P \cdot t$
  - Association série : $R_{eq} = \sum R_i$ ; parallèle : $\frac{1}{R_{eq}} = \sum \frac{1}{R_i}$
  - Chute de tension DC : $\Delta U = 2 \cdot I_b \cdot L \cdot \frac{\rho}{S}$, $\Delta U\% = 100 \cdot \frac{\Delta U}{U}$
  - Court-circuit DC simplifié (si $R_{source}$ connue) : $I_{cc,DC} = \frac{U_0}{R_{source} + 2 \cdot \rho_{20} L / S}$
- **AC monophasé (1~)** :
  - $P = U \cdot I \cdot \cos\varphi$, $S = U \cdot I$, $Q = U \cdot I \cdot \sin\varphi = \sqrt{S^2 - P^2}$, $I_b = \frac{P}{U \cdot \cos\varphi}$
  - $\Delta U = 2 \cdot I_b \cdot L \cdot \left(\frac{\rho}{S}\cos\varphi + X \sin\varphi\right)$
- **AC triphasé (3~)** :
  - $P = \sqrt{3} \cdot U_L \cdot I_L \cdot \cos\varphi$, $S = \sqrt{3} \cdot U_L \cdot I_L$, $Q = \sqrt{3} \cdot U_L \cdot I_L \cdot \sin\varphi$
  - $\Delta U = \sqrt{3} \cdot I_L \cdot L \cdot \left(\frac{\rho}{S}\cos\varphi + X \sin\varphi\right)$
  - Déséquilibre phases : $\delta\% = \frac{\max(P_{L1},P_{L2},P_{L3}) - \min(P_{L1},P_{L2},P_{L3})}{\overline{P}} \times 100$
- **Condition de protection des conducteurs (IEC 60364-4-43)** :
  - $I_b \le I_n \le I_z = I_{z0} \cdot k_T \cdot k_g$ (avec $k_T = \sqrt{\frac{T_{max} - T_{amb}}{T_{max} - 30}}$ non arrondi avant produit).
- **Mise à la terre & DDR (IEC 60364-4-41)** :
  - Régime TT : $U_c = R_t \cdot I_{\Delta n} \le U_L$ (50 V locaux secs, 25 V locaux humides).
- **Installations spécialisées** :
  - Éclairage (flux lumineux indicatif $\Phi = \frac{E_{lux} \cdot A}{\eta_{lum} \cdot MF}$ + puissance & circuit), prises de courant (circuits 16 A / 20 A, limites de socles indicatives), circuits spécialisés (moteur/HVAC/chauffe-eau), tableaux électriques (puissance foisonnée & courant d'emploi $I_{TGBT}$), parafoudre SPD (évaluation indicatrice d'exposition $N_g$ / ligne aérienne).

---

## Courants faibles (moteur 2.1.0)

`app/Engine/LowVoltage` : `VideoSurveillanceEngine` (module `video_surveillance`) et `SecuritySystemEngine`
(modules `access_control`, `intrusion_alarm`, `intercom`, `fire_detection`).

| Grandeur | Formule | Limites |
|---|---|---|
| Stockage vidéo | `S = Σ(N · D / 8 · 3600 · h) × jours × (1 + marge)` | Débit constant ; 1 To = 1 000 Go |
| Caméras par switch | `min(ports, ⌊budget PoE / (P_max / 0,841 × (1 + réserve))⌋)` | Pire cas IEEE 802.3af (12,95 W pour 15,4 W) |
| Liaison cuivre | `L ≤ 90 m` fixe | ISO/IEC 11801-1 |
| Batterie par centrale | `C = 1,25 × (I_repos · t_repos + I_action · t_action)` | Batteries 12 V au plomb, température normale |
| Alimentation | `I = I_action + 0,8 · C_installée / 24` | Tous les appareils en action ensemble |

Une puissance ou un courant absent n'est jamais remplacé par une valeur supposée : les quantités restent
calculées, la consommation est laissée vide et la donnée manquante est signalée.

**À valider par un professionnel :** implantation de la détection incendie (EN 54-14 ou équivalent),
déverrouillage des issues de secours, chute de tension vers les serrures et sirènes éloignées, longueur du coaxial.

---

## Électricité par pièce (moteur 2.1.0)

`app/Engine/Electrical/RoomElectricalEngine` (module `room_electrical`) : des pièces et appareils aux circuits, au tableau et au matériel.

| Grandeur | Règle | Limites |
|---|---|---|
| Circuits | 8 points lumineux ; 12 prises (20 A, 2,5 mm²) ou 8 (16 A, 1,5 mm²) ; 6 prises en cuisine ; 1 circuit par appareil dédié | Repères du logement NF C 15-100, indicatifs |
| Section | `Ib ≤ In ≤ Iz · kT · kG` et ΔU sous la limite du profil | Cuivre PVC, méthode B1, charge en bout de circuit |
| Différentiel | 8 circuits au plus ; `I ≥ Σ In (longue durée) + 0,5 · Σ In (autres)` | 30 mA, type A ou AC selon l'appareil |
| Puissance appelée | éclairage 100 % + prises (3 600 W max par circuit) × ks + appareils dédiés × ks | ks réglables (20 % et 70 % au départ) |
| Coffret | modules occupés × (1 + réserve) / modules par rangée | Disposition indicative |
| Câble | distance au tableau + distance entre points + chutes | Estimation, à mesurer sur place |

**À valider par un professionnel :** pouvoir de coupure, sélectivité, prise de terre, câble d'arrivée et volumes de la salle de bain.
