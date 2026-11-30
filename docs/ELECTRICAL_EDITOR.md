# SolarCalc — Architecture de l'Éditeur Électrique & Plans Architecturaux

## 1. Principes de Conception (Modules 10, 11 & 12)

L'éditeur est conçu comme un **module frontend indépendant** (`resources/js/modules/electrical-editor/`) couplé au backend uniquement par des contrats JSON versionnés (`schema_version: "1.0"`).

### Pourquoi un noyau SVG vectoriel pur + Netlist topologique ?
- **Précision CAO** : coordonnées en millimètres / grille logique, zoom infini sans pixelisation.
- **Connexions électriques réelles** : un fil relie un `portId` d'un composant A à un `portId` d'un composant B (générant une **netlist** exploitable : détection de circuits ouverts, incompatibilités AC/DC, extraction automatique de nomenclature BOM).
- **Exports natifs fidèles** : le même modèle géométrique produit un export **SVG** propre, un export **PDF** vectoriel haute qualité et un export **DXF** (R12 / AC1009 compatible AutoCAD / LibreCAD / QCAD) avec calques préservés.
- **Testabilité** : toute la logique géométrique, snap, routing, undo/redo, netlist et export DXF réside dans `core/` et `exporters/`, testée unitairement via Vitest.

---

## 2. Modèle Documentaire JSON (`DiagramDocument`)

```ts
interface DiagramDocument {
  schemaVersion: '1.0';
  mode: 'single_line' | 'multi_line' | 'pv_schematic' | 'control_circuit' | 'architectural_plan';
  metadata: {
    title: string;
    drawingNumber: string;
    revision: string;
    standard: 'IEC';
    scale: string;          // ex: "1:1" ou "1:50" (plan archi)
    unit: 'mm' | 'm';
    gridSize: number;
    pageFormat: 'A4' | 'A3' | 'A2';
    orientation: 'landscape' | 'portrait';
  };
  layers: Layer[];          // id, name, visible, locked, color, kind ('electrical'|'pv'|'control'|'architecture'|'annotations')
  nodes: SchematicNode[];   // composants électriques ou appareillages archi
  wires: WireConnection[];  // connexions port-à-port avec sommets orthogonaux + métadonnées conducteur (section, type)
  annotations: Annotation[];// textes, cadres, cotes, cartouche
  architecture?: {          // présent et actif pour le module 12 (plans architecturaux)
    walls: WallElement[];   // x1, y1, x2, y2, thicknessMm
    rooms: RoomPolygon[];   // points[], name, areaM2
    openings: Opening[];    // wallId, offset, widthMm, type ('door'|'window')
  };
}
```

---

## 3. Bibliothèque de Symboles SVG Normalisés IEC

Organisée par familles et extensible par registre déclaratif :

1. **Photovoltaïque (DC)** : panneau PV, string PV, boîte de jonction DC, fusible gPV, parafoudre DC (SPD), sectionneur DC, régulateur MPPT, batterie / parc batteries, BMS, onduleur hybride / on-grid / off-grid.
2. **Distribution & Protections AC** : disjoncteur magnéto-thermique, disjoncteur différentiel (DDR), interrupteur-sectionneur, fusible AC, parafoudre AC, jeu de barres, TGBT, tableau divisionnaire, compteur d'énergie, prise de terre.
3. **Sources & Puissance Industrielle** : réseau public, transformateur MT/BT, groupe électrogène, inverseur de source (ATS), onduleur ASI/UPS.
4. **Commande & Moteurs** : contacteur (bobine + contacts NO/NC), relais thermique, bouton poussoir marche/arrêt, arrêt d'urgence, moteur asynchrone mono/triphasé, démarreur / variateur de vitesse, voyant de signalisation.
5. **Implantation Architecturale (Module 12)** : prise 2P+T, prise double, prise spécialisée, interrupteur simple/va-et-vient, bouton poussoir, point lumineux plafond/applique, détecteur de présence, tableau électrique mural, boîte de dérivation.

Chaque symbole déclare :
- `type`, `category`, `prefix` de repérage automatique (`PV`, `B`, `INV`, `Q`, `F`, `KM`, `M`, `T`, `G`, `X`, `S`, `E`),
- `width`, `height`,
- `ports`: liste `{ id, x, y, direction, domain: 'DC' | 'AC_1P' | 'AC_3P' | 'PE' | 'CONTROL' }`,
- `defaultProps`: tension, calibre, puissance, référence catalogue optionnelle,
- `svgPaths`: primitives vectorielles réutilisées aussi bien pour le rendu écran que pour l'export DXF (lignes, cercles, arcs, polylignes, textes).

---

## 4. Fonctionnalités Interactives de l'Éditeur

- **Canvas** : zoom fluide (molette + boutons + Fit to screen), pan (espace/clic milieu), grille magnétique activable/désactivable.
- **Édition** : glisser-déposer depuis la palette, sélection simple/multiple, déplacement aligné sur grille, rotation par pas de 90°, alignement (gauche, centre, droite, haut, bas, distribution), duplication, suppression propre (supprime les fils orphelins).
- **Connexions électriques** : clic sur un port source → prévisualisation orthogonale → clic sur port cible ; validation de compatibilité de domaine (avertissement visuel si liaison DC sur AC) ; édition section/type de câble sur le fil.
- **Calques & Propriétés** : visibilité/verrouillage par calque, panneau inspecteur typé, numérotation automatique séquentielle des repères (`Q1`, `Q2`…).
- **Historique** : pile Undo/Redo côté client + sauvegarde versionnée (`diagram_versions`) côté MySQL avec note de révision et possibilité de rouvrir/restaurer une version antérieure.
- **Mode Plan Architectural (Module 12)** : outils dédiés pour tracer des murs cotés, définir des pièces avec calcul automatique de surface ($m^2$), insérer portes/fenêtres sur les murs, puis poser prises, interrupteurs, luminaires et tableaux sur le calque électrique avec calcul des longueurs de câbles.

---

## 5. Exports

| Format | Mécanisme | Contenu |
|---|---|---|
| **SVG** | Sérialisation vectorielle pure depuis `DiagramDocument` | Calques `<g id="layer-...">`, styles inline, cartouche technique, prêt pour impression ou intégration rapport. |
| **PDF** | Envoi du SVG propre + métadonnées cartouche au `PdfRenderer` serveur (ou export vectoriel A4/A3 paysage) | Planche normée avec cartouche projet, bâtiment, version, date et avertissement. |
| **DXF** | Générateur DXF ASCII (`AC1009` / R12) dans `exporters/dxfExporter.ts` | Sections `HEADER`, `TABLES` (calques & couleurs), `ENTITIES` (`LINE`, `LWPOLYLINE`/`POLYLINE`, `CIRCLE`, `TEXT`) ouvrables dans AutoCAD, LibreCAD et QCAD. |
