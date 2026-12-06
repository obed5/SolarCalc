# SolarCalc — Vision Produit (`PROJECT-VISION.md`)

> Date : 2026-12-06  
> Version cible : **SolarCalc v2.0 — Plateforme d'Ingénierie Solaire & Électrotechnique**

---

## 1. Positionnement

**SolarCalc** est un poste de travail technique d'ingénierie photovoltaïque et électrotechnique — **pas une calculatrice générique**. Il est conçu d'abord pour un ingénieur / technicien en usage personnel ou bureau d'études (notamment en Afrique centrale / RDC avec bi-devise USD/CDF et profils normatifs IEC configurables), sur une **architecture multi-utilisateurs isolée par organisation** permettant d'évoluer sans refonte vers une plateforme collaborative.

---

## 2. Séparation stricte des 5 piliers métier

1. **Gestion des projets** (`app/Domains/Projects`, `Buildings`) : cycle complet (création, édition, duplication, archivage/restauration, visibilité privé/partagé, variantes de dimensionnement comparables, historique complet des calculs, export).
2. **Dimensionnement solaire photovoltaïque** (`app/Engine/Energy`, `app/Engine/Solar`, `app/Engine/Compatibility`, `app/Engine/Simulation`) : bilan énergétique détaillé, champ PV, batteries/BMS, **régulateur de charge MPPT/PWM**, onduleurs, compatibilité thermique/électrique IEC 62548 et simulation horaire 24 h / 8 760 h.
3. **Calculs électriques indépendants & projet** (`app/Engine/Electrical`) : moteur autonome accessible **avec ou sans projet** couvrant DC, AC monophasé, AC triphasé et calculs d'installations (éclairage, prises, circuits spécialisés, tableaux, terre, DDR, surintensités, surtensions) selon un profil normatif versionné.
4. **Conception des schémas électriques** (`resources/js/modules/electrical-editor/`) : éditeur graphique vectoriel pour 10 familles de schémas (PV, DC, AC mono, AC tri, tableaux, distribution, commande, protection, terre, unifilaire/multifilaire + plans architecturaux), bibliothèque IEC enrichie, vérifications topologiques/électriques et cohérence calculs↔schémas, exports SVG/DXF/PDF/PNG.
5. **Rapports, Devis & Administration** (`app/Domains/Reports`, `Quotations`, `Administration`) : rapports techniques PDF complets (hypothèses, formules, normes, schémas, alertes), exports tableur Excel/CSV, devis bi-devises USD/CDF synchronisés aux études et schémas, RBAC, journal d'audit et sauvegardes MySQL chiffrées/vérifiées.

---

## 3. Principes scientifiques et d'ingénierie non négociables

- **Aucune caractéristique d'équipement inventée** : toute référence catalogue porte source et fiche technique ; les données de démonstration sont explicitement isolées (`is_demo = true`, badge `DÉMO`).
- **Transparence totale** : chaque résultat expose ses entrées, unités explicites, hypothèses, formules documentées, conditions de validité, limites, données manquantes, avertissements et erreurs.
- **Zéro arrondi prématuré** : précision flottante complète pendant les étapes intermédiaires ; arrondi exclusivement à la restitution.
- **Honnêteté réglementaire** : un schéma graphiquement propre ou une note de calcul automatisée ne constituent jamais une certification réglementaire ; toute recommandation de section ou de protection précise ses hypothèses et conditions de pose et rappelle la validation requise par un ingénieur habilité.
