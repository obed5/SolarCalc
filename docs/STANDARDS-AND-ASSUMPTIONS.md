# SolarCalc — Référentiels Normatifs, Hypothèses & Limites (`STANDARDS-AND-ASSUMPTIONS.md`)

> Date : 2026-12-06

---

## 1. Référentiels normatifs sélectionnables (`norm_profiles`)

Chaque projet sélectionne un profil normatif explicite. Chaque exécution de calcul sauvegarde un **instantané immuable** (`norm_profile_snapshot_json`) comprenant le code, l'édition/version, la référence normative, le domaine d'application et les limites.

| Code | Nom | Édition | Références | Domaine d'application | Limites explicites |
|---|---|---|---|---|---|
| `IEC-INTL` | IEC International | 2024 | IEC 60364-5-52, IEC 60364-4-41, IEC 62548-1, IEC 60909-0 | Installations BT ≤ 1 000 V AC / ≤ 1 500 V DC, résidentiel, tertiaire, industriel léger, PV autonome/hybride/raccordé | Ne couvre pas la HTA (> 1 kV AC), les zones ATEX, les hôpitaux groupe 2 ni les études de sélectivité dynamique complète par courbes constructeur. |
| `CD-SNEL` | RDC — Référentiel SNEL / IEC | 2024 | IEC 60364 adapté RDC (230/400 V 50 Hz, ambiance 35 °C) | Installations BT et systèmes solaires hybrides/autonomes en République Démocratique du Congo | Les variations de tension réseau locales et la qualité de prise de terre doivent être mesurées sur site au telluromètre et analyseur réseau. |
| `FR-NFC` | France — NF C 15-100 / UTE C 15-712 | 2024 | NF C 15-100, UTE C 15-712-1 / 712-2 | Installations électriques BT et générateurs PV en France | Ne remplace pas le contrôle CONSUEL ni les fiches techniques certifiées de chaque appareillage. |

---

## 2. Hypothèses techniques par défaut (toujours visibles et modifiables)

| Domaine | Paramètre | Valeur par défaut | Condition / Justification |
|---|---|---|---|
| **Énergie** | Jours / mois ; Jours / an | `30,4375 j/mois` (`365,25/12`) ; `365 j/an` | Convention d'énergie annuelle standard. |
| **Énergie** | Période diurne | `06h00 – 18h00` | Modifiable par bâtiment/étude selon latitude. |
| **PV** | NOCT fallback | $T_{cell,max} = T_{max} + 30\text{ °C}$ | Appliqué uniquement si `NOCT` absent de la fiche panneau (avec avertissement). |
| **PV** | $\beta_{Voc}$ fallback | `-0,30 %/°C` | Appliqué uniquement si absent de la fiche panneau (signalé en `missing_data`). |
| **PV / MPPT** | Facteur sécurité courant $I_{sc}$ | `1,25` (`IEC 62548-1`) | Majoration courant continu permanent PV ; fusibles gPV obligatoires dès $N_p \ge 3$ strings/MPPT. |
| **Batteries** | Tension min décharge | $0{,}90 \cdot U_{bus}$ | Hypothèse conservatrice pour le courant max de décharge BMS à pleine puissance. |
| **Câbles IEC** | Température référence air / sol | `30 °C` air / `20 °C` sol (`IEC 60364-5-52`) | Facteurs $k_T$ (PVC 70 °C, XLPE 90 °C) et $k_g$ (groupement) appliqués sans arrondi prématuré. |
| **Câbles IEC** | Réactance linéique $X$ | `0,08 mΩ/m` (`0,00008 Ω/m`) | Valeur usuelle câbles BT multiconducteurs ; réactance nulle en DC. |
| **Court-circuit** | Méthode impédances simplifiée | $R_{am} = 0{,}3 \cdot Z_{am}$, $X_{am} = 0{,}95 \cdot Z_{am}$, $\rho_{20°C}$ | Estimation préliminaire BT ; ne remplace pas une étude IEC 60909 complète avec impédance transformateur/groupe exacte. |
| **Terre** | Estimation piquets verticaux | $R_t \approx \frac{\rho_{sol}}{L \cdot n} \cdot k_{couplage}$ ($k=1{,}15$ si $n>1$) | Ordre de grandeur uniquement ; **mesure tellurométrique sur site obligatoire**. |

---

## 3. Règle de non-universalité & validation par ingénieur qualifié

Aucune section de câble, aucun calibre de disjoncteur/fusible et aucun schéma généré par SolarCalc ne doit être présenté comme universel :
- Toute recommandation de câble affiche explicitement **métal (Cu/Al), isolant (PVC/XLPE), mode de pose (B1/B2/C/D/E), température ambiante, nombre de circuits groupés et limite de chute de tension retenue**.
- Toute étude destinée à exécution chantier doit être vérifiée et signée par un **ingénieur électricien / photovoltaïque habilité** avec les fiches techniques constructeur réelles et les mesures terrain (ensoleillement, ombrage 3D, résistivité du sol, impédance de boucle).

---

## 4. Livre des normes

- Source unique : `app/Engine/Standards/StandardsLibrary.php` (page `/standards`, version PDF `/standards/pdf`). Résumés rédigés pour l'application, jamais le texte officiel.
- Chaque module de calcul y déclare ses normes avec un statut : règle appliquée, cadre de la méthode, à vérifier. Un calcul sans norme déclarée ne peut pas être enregistré, sauf l'analyse financière (`NON_NORMATIVE`).
- Les normes sont figées avec chaque calcul dans `norm_profile_snapshot_json.standards`. Les calculs plus anciens affichent celles du livre actuel.
- Pour mettre à jour une édition : vérifier la page de l'éditeur, puis modifier `edition`, `url` et `CHECKED_ON`.
