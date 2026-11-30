# SolarCalc — Spécification du Moteur de Calcul (`app/Engine/`)

> Version initiale du moteur : `1.0.0`  
> Langage : PHP 8.3 strict (`declare(strict_types=1)`), zéro dépendance HTTP / ORM / React.

---

## 1. Contrat Commun de Sortie (`EngineResult`)

Chaque calcul renvoie un objet immuable structuré :
- `engineVersion`: string (`"1.0.0"`)
- `status`: `'valid' | 'valid_with_warnings' | 'invalid' | 'incomplete'`
- `inputs`: tableau normalisé des entrées reçues
- `units`: carte explicite `{ champ: unité }` (`W`, `Wh/j`, `kWc`, `V`, `A`, `Ah`, `mm²`, `Ω`, `%`, `°C`, `m`)
- `outputs`: grandeurs calculées arrondies avec précision documentée
- `assumptions`: liste structurée des hypothèses physiques/normatives utilisées
- `missingData`: liste des données absentes bloquant ou dégradant le calcul
- `warnings`: anomalies non bloquantes ou marges faibles
- `errors`: violations de limites matérielles ou normatives
- `disclaimer`: mention réglementaire obligatoire

---

## 2. Module Bilan Énergétique (`EnergyBalanceEngine`)

Pour chaque appareil $i$ de puissance $P_i$ (W), quantité $q_i$, durée $t_i$ (h/j), facteur d'utilisation $k_{u,i} \in (0, 1]$, facteur de simultanéité $k_{s,i} \in (0, 1]$, facteur de puissance $\cos\varphi_i \in (0, 1]$, facteur de démarrage $k_{start,i} \ge 1$ :

- Puissance installée : $P_{inst} = \sum_i q_i \cdot P_i$
- Puissance appelée active : $P_{app} = \sum_i q_i \cdot P_i \cdot k_{u,i} \cdot k_{s,i}$
- Puissance apparente appelée : $S_{app} = \sum_i \frac{q_i \cdot P_i \cdot k_{u,i} \cdot k_{s,i}}{\cos\varphi_i}$
- Puissance de pointe (pire démarrage simultané sur la base appelée) :
  $P_{peak} = P_{app} + \max_i\big(P_i \cdot (k_{start,i} - 1)\big)$
- Consommation journalière : $E_{day} = \sum_i q_i \cdot P_i \cdot t_i \cdot k_{u,i}$ (Wh/j)
- Consommation mensuelle (30,4375 j moyen ou calendrier réel) et annuelle ($E_{year} = 365 \cdot E_{day} / 1000$ kWh/an)
- Courbe horaire 24 h : pour chaque heure $h \in \{0..23\}$, $P(h) = \sum_i q_i \cdot P_i \cdot k_{u,i} \cdot w_{i,h}$ où $\sum_{h=0}^{23} w_{i,h} = t_i$ (normalisation explicite documentée).

---

## 3. Dimensionnement Photovoltaïque (`PvSizingEngine`)

- Entrées obligatoires : $E_{day}$ (Wh/j), $\text{HSP}$ (h/j) + source documentée, panneau catalogue ($P_{stc}$, surface, poids).
- Performance Ratio composite (si non forcé) :
  $\text{PR} = (1 - l_{temp})(1 - l_{soiling})(1 - l_{shading})(1 - l_{mismatch})(1 - l_{dc})(1 - l_{inv}) \cdot \eta_{sys}$
  (avec facteur d'orientation/inclinaison explicite si saisi).
- Puissance crête requise :
  $$P_{pv,req} = \frac{E_{day}}{\text{HSP} \cdot \text{PR}} \quad (\text{Wc})$$
- Nombre de panneaux : $N_{pv} = \lceil P_{pv,req} / P_{stc} \rceil$
- Puissance installée : $P_{pv,inst} = N_{pv} \cdot P_{stc}$
- Production estimée : $E_{prod,day} = P_{pv,inst} \cdot \text{HSP} \cdot \text{PR}$
- Vérification surface : si `roof_area_m2` renseignée et $N_{pv} \cdot A_{panel} > A_{roof}$ → `warning` ou `error` explicite.

---

## 4. Dimensionnement Batteries (`BatterySizingEngine`)

- Énergie à stocker pour $J_{aut}$ jours d'autonomie (sur fraction autonome $f_{aut} \in (0, 1]$, par défaut $1.0$ en off-grid) :
  $$E_{bat,req} = \frac{E_{day} \cdot f_{aut} \cdot J_{aut}}{\text{DoD} \cdot \eta_{bat} \cdot \eta_{inv} \cdot k_{temp,bat}}$$
- Capacité requise en Ah à la tension nominale du parc $U_{bus}$ (12 / 24 / 48 / HV) :
  $$C_{req} = \frac{E_{bat,req}}{U_{bus}}$$
- Configuration catalogue ($U_{unit}$, $C_{unit}$, $I_{chg,max}$, $I_{dis,max}$) :
  - $N_s = \text{round}(U_{bus} / U_{unit})$ (erreur si $U_{bus}$ non multiple exact de $U_{unit}$).
  - $N_p = \lceil C_{req} / C_{unit} \rceil$.
  - Capacité installée : $C_{inst} = N_p \cdot C_{unit}$ (Ah), $E_{inst} = N_s \cdot N_p \cdot U_{unit} \cdot C_{unit} / 1000$ (kWh).
- Vérifications BMS :
  - Courant de décharge max à pleine charge onduleur : $I_{dis,req} = \frac{P_{load,max}}{\eta_{inv} \cdot U_{min,bat}} \le N_p \cdot I_{dis,max}$.
  - Courant de charge PV max : $I_{chg,pv} = \frac{P_{pv,inst} \cdot \eta_{mppt}}{U_{bus}} \le N_p \cdot I_{chg,max}$.

---

## 5. Moteur de Compatibilité (`SystemCompatibilityEngine`)

### 5.1 Tension à froid ($V_{oc,cold}$) — Critique sécurité (IEC 62548)
À partir de $V_{oc,stc}$, coefficient de température $\beta_{Voc}$ ($\%/^\circ\text{C}$, négatif) et température minimale site $T_{min}$ ($^\circ\text{C}$) :
$$V_{oc}(T_{min}) = V_{oc,stc} \cdot \left(1 + \frac{\beta_{Voc}}{100} \cdot (T_{min} - 25)\right)$$
Pour $N_s$ panneaux en série :
$$V_{oc,string}(T_{min}) = N_s \cdot V_{oc}(T_{min}) \le V_{dc,max,inverter}$$
- Si dépassé : **ERREUR CRITIQUE** (risque destruction onduleur/MPPT).
- Si marge $< 5\%$ : **AVERTISSEMENT**.

### 5.2 Tension MPPT à chaud ($V_{mpp,hot}$) et à froid ($V_{mpp,cold}$)
Température cellule maximale estimée : $T_{cell,max} = T_{max} + \frac{\text{NOCT} - 20}{800} \cdot 1000$ (ou $\Delta T = 30^\circ\text{C}$ documenté si NOCT manquant).
$$V_{mpp}(T_{cell,max}) = V_{mpp,stc} \cdot \left(1 + \frac{\beta_{Vmpp}}{100} \cdot (T_{cell,max} - 25)\right)$$
Vérifications :
- $N_s \cdot V_{mpp}(T_{cell,max}) \ge V_{mppt,min}$ (sinon avertissement/erreur de décrochage MPPT en chaleur).
- $N_s \cdot V_{mpp}(T_{min}) \le V_{mppt,max}$.

### 5.3 Courants, Puissance PV & BMS
- $N_p \cdot I_{mpp} \le I_{mppt,max}$ (avertissement écrêtage courant si dépassé).
- $N_p \cdot I_{sc} \cdot 1.25 \le I_{sc,max,mppt}$ (erreur critique si dépassé).
- Ratio DC/AC : $R_{dc/ac} = P_{pv,inst} / P_{ac,nom}$ et $P_{pv,inst} \le P_{pv,max,inverter}$.
- Compatibilité batterie/BMS : tension bus, fenêtre de tension, courants charge/décharge, protocole communication BMS si renseigné.

---

## 6. Simulation Énergétique Horaire (`HourlySimulationEngine`)

Pour chaque pas $t \in [0, N-1]$ ($N = 24$ ou $N = 8760$, $\Delta t = 1\text{ h}$) :
1. $E_{pv}(t) = P_{pv,inst} \cdot \text{Irr}_{norm}(t) \cdot \text{PR}_{sim}$
2. $E_{load}(t) = P_{load}(t) \cdot \Delta t$
3. Autoconsommation directe : $E_{direct}(t) = \min(E_{pv}(t), E_{load}(t))$
4. Si $E_{pv}(t) > E_{load}(t)$ (surplus) :
   - Charge batterie bornée par $P_{chg,max}$ et $E_{bat,max} - E_{soc}(t)$ avec rendement $\eta_{chg} = \sqrt{\eta_{bat}}$.
   - Reste = énergie écrêtée ou injectée réseau.
5. Si $E_{load}(t) > E_{pv}(t)$ (déficit) :
   - Décharge batterie bornée par $P_{dis,max}$ et $E_{soc}(t) - E_{bat,min}$ (avec $E_{bat,min} = E_{bat,nom} \cdot (1 - \text{DoD})$) et rendement $\eta_{dis} = \sqrt{\eta_{bat}}$.
   - Reste = appoint réseau / groupe électrogène (hybride) ou **Énergie Non Satisfaite (ENS)**.
6. Vérification de conservation de l'énergie à chaque pas et sur la période globale (assertion dans les tests unitaires).

---

## 7. Calculs Électriques (`ElectricalCalculationEngine` — IEC 60364 / IEC 60909)

1. **Courant d'emploi $I_b$** :
   - DC : $I_b = \frac{P}{U}$
   - AC monophasé : $I_b = \frac{P}{U \cdot \cos\varphi}$
   - AC triphasé : $I_b = \frac{P}{\sqrt{3} \cdot U_L \cdot \cos\varphi}$
2. **Ampacité & Facteurs de correction (IEC 60364-5-52)** :
   - Tables de référence $I_{z0}(S, \text{matériau}, \text{isolant}, \text{pose})$ (Cu/Al, PVC 70°C / XLPE 90°C, poses B1/B2/C/E/D).
   - Courant admissible corrigé : $I_z = I_{z0} \cdot k_T \cdot k_g \ge I_n \ge I_b$.
3. **Chute de tension ($\Delta U$)** :
   - Facteur $b$ : $b = 2$ (DC & AC mono), $b = \sqrt{3}$ (AC tri).
   - $\Delta U = b \cdot I_b \cdot L \cdot \left(\frac{\rho_T}{S} \cos\varphi + \lambda \sin\varphi\right)$ (en DC : $\cos\varphi = 1, \sin\varphi = 0$), avec $\rho_{Cu,70^\circ C} = 0.0217\ \Omega\cdot\text{mm}^2/\text{m}$, $\rho_{Cu,90^\circ C} = 0.0225$, $\rho_{Al,70^\circ C} = 0.0355$, $\rho_{Al,90^\circ C} = 0.0368$, $\lambda = 0.00008\ \Omega/\text{m}$.
   - $\Delta U\% = 100 \cdot \frac{\Delta U}{U} \le \Delta U_{max,norm}\%$.
   - Sélection automatique de la plus petite section normalisée satisfaisant **simultanément** ampacité et chute de tension.
4. **Protections** :
   - Calibre normalisé $I_n \in \{6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 400, 630\}\text{ A}$ tel que $I_b \le I_n \le I_z$.
   - Fusible string PV (IEC 62548) : obligatoire si $N_p \ge 3$, $1.5 \cdot I_{sc} \le I_{n,fuse} \le 2.4 \cdot I_{sc}$ (et $\le I_{mod,max\_fuse}$).
5. **Court-circuit simplifié ($I_{cc}$)** :
   - Méthode des impédances amont + câble ($R_{tot}, X_{tot}$) : $I_{cc3} = \frac{c \cdot U_L}{\sqrt{3} \cdot \sqrt{R_{tot}^2 + X_{tot}^2}}$ (triphasé) et $I_{cc1}$ (monophasé) avec avertissement explicite de méthode simplifiée nécessitant étude détaillée IEC 60909 pour installations HT/industrielles complexes.
6. **Mise à la terre** :
   - Piquet vertical : $R_t \approx \frac{\rho_{sol}}{L_{piquet}}$ ; $n$ piquets en parallèle avec facteur de couplage.
   - Vérification régime TT : $R_t \cdot I_{\Delta n} \le U_L$ (ex. $50\text{ V}$).
7. **Équilibrage des phases (L1 / L2 / L3)** :
   - Somme des puissances par phase ($P_{L1}, P_{L2}, P_{L3}$), taux de déséquilibre $\delta = \frac{\max(P_k) - \min(P_k)}{\overline{P}} \times 100\%$, avertissement si $> 15\%$ et algorithme glouton LPT (Longest Processing Time) proposant une réaffectation optimale des circuits monophasés.
