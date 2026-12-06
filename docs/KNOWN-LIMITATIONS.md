# SolarCalc — Limites Connues & Points à Validation Ingénieur (`KNOWN-LIMITATIONS.md`)

> Date : 2026-12-06

---

## 1. Limites techniques des modèles de calcul

1. **Modèle d'irradiance & ombrage** : Le dimensionnement PV et la simulation horaire reposent sur une HSP (annuelle ou mensuelle) et une courbe solaire normalisée de ciel clair. Les masques proches 3D, l'albédo bifacial avancé et les données météorologiques horaires réelles TMY (fichier EPW/PVGIS horaire) ne sont pas simulés en 3D.
2. **Courts-circuits (IEC 60909)** : Le calcul $I_{cc}$ en bout de circuit utilise la méthode simplifiée des impédances ($R/X$ amont forfaitaire). Une étude de sélectivité complète, d'arc flash ou de court-circuit en réseau maillé/HTA nécessite un logiciel dédié et les impédances exactes transformateur/groupe.
3. **Prise de terre** : La formule $R_t \approx \frac{\rho}{L \cdot n} \cdot k_{couplage}$ est un ordre de grandeur préliminaire. Une mesure tellurométrique réelle sur site est **obligatoire** avant mise sous tension.
4. **Régulateurs & onduleurs** : Les courbes de rendement dynamiques en fonction de la charge partielle et de la température de boîtier ne sont pas modélisées (rendement nominal/européen constant).
5. **Éditeur de schémas & DXF** : L'import DXF supporte le format **DXF ASCII** (`LINE`, `LWPOLYLINE`, `CIRCLE`, `ARC`, `TEXT`, `MTEXT`) ; les fichiers DWG binaires propriétaires doivent d'abord être exportés en DXF ASCII ou PDF depuis AutoCAD/LibreCAD. Les vérifications de schémas détectent les incohérences topologiques/électriques modélisées mais **ne constituent jamais une attestation de conformité normative**.

---

## 2. Points exigeant une validation par un ingénieur qualifié

- Validation finale des sections de câbles et calibres de protections sur base des fiches techniques réelles des câbles, disjoncteurs, fusibles gPV et parafoudres.
- Vérification des conditions réelles de pose (chemins de câbles, traversées de parois, ambiance thermique réelle, harmoniques de rang 3 en triphasé).
- Validation de la tenue mécanique toiture (charpente, vent, neige) à partir du poids total calculé.
- Validation réglementaire locale (SNEL / CONSUEL / bureau de contrôle agréé) et essais de mise en service (continuité PE, isolement, déclenchement DDR, résistance de terre).

---

## 3. Évolutions futures identifiées (hors périmètre v2.0)

- Import automatique en ligne des séries horaires PVGIS / NASA POWER via API externe (nécessite connectivité internet constante ; SolarCalc reste 100 % utilisable hors ligne).
- Authentification à deux facteurs (2FA TOTP) et Passkeys avec écrans de gestion dédiés dans le profil utilisateur.
- Gestion complète multi-tableaux hiérarchiques (`electrical_boards` arborescents) et courbes temps-courant de sélectivité constructeur.
