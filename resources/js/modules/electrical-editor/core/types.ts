export type DiagramMode =
    | 'pv_schematic'
    | 'dc_schematic'
    | 'ac_single_phase'
    | 'ac_three_phase'
    | 'panel_board'
    | 'distribution'
    | 'control_circuit'
    | 'protection'
    | 'earthing'
    | 'single_line'
    | 'multi_line'
    | 'architectural_plan';

export type ElectricalDomain = 'DC' | 'AC_1P' | 'AC_3P' | 'PE' | 'CONTROL';

export type PortPolarity = '+' | '-' | 'L' | 'N' | 'PE' | 'COIL' | null;

export type SymbolRole =
    | 'source'
    | 'battery'
    | 'conversion'
    | 'protection'
    | 'switching'
    | 'distribution'
    | 'load'
    | 'earth'
    | 'control'
    | 'architectural';

export type LayerKind = 'architecture' | 'pv' | 'electrical' | 'control' | 'annotations';

export interface Layer {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    color: string;
    kind: LayerKind;
}

export interface PortDefinition {
    id: string;
    label: string;
    x: number; // local coordinate relative to node top-left
    y: number;
    domain: ElectricalDomain;
    polarity?: PortPolarity;
}

export type VectorPrimitive =
    | { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string }
    | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke?: string; dash?: boolean }
    | { kind: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string }
    | { kind: 'text'; x: number; y: number; text: string; size?: number; anchor?: 'start' | 'middle' | 'end' };

export interface SymbolDefinition {
    type: string;
    name: string;
    category: 'pv' | 'distribution' | 'sources' | 'control' | 'architectural';
    role: SymbolRole;
    prefix: string;
    defaultLayerId: string;
    width: number;
    height: number;
    ports: PortDefinition[];
    primitives: VectorPrimitive[];
    defaultProps: Record<string, string>;
}

export interface SchematicNode {
    id: string;
    symbolType: string;
    designation: string; // e.g., PV1, Q1, INV1, KM1, M1, X1
    label: string;
    x: number;
    y: number;
    rotation: 0 | 90 | 180 | 270;
    layerId: string;
    props: Record<string, string>;
}

export interface WireConnection {
    id: string;
    fromNodeId: string;
    fromPortId: string;
    toNodeId: string;
    toPortId: string;
    layerId: string;
    domain: ElectricalDomain;
    cableSpec: string; // e.g. "3G2.5 mm² Cu XLPE" or "2x6 mm² H1Z2Z2-K"
    label: string;
}

export interface AnnotationItem {
    id: string;
    x: number;
    y: number;
    text: string;
    layerId: string;
    fontSize: number;
}

export interface WallElement {
    id: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    thicknessMm: number;
    layerId: string;
}

export interface OpeningElement {
    id: string;
    wallId: string;
    type: 'door' | 'window';
    offsetRatio: number; // 0.1..0.9 along wall
    widthM: number;
    layerId: string;
}

export interface RoomElement {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    layerId: string;
}

export interface UnderlayConfig {
    url: string;
    filename: string;
    x: number;
    y: number;
    width: number;
    height: number;
    rotationDeg?: 0 | 90 | 180 | 270;
    opacity: number; // 0.1 .. 1.0
    visible: boolean;
    locked: boolean;
    includeInExport: boolean;
}

export interface CableRunPath {
    id: string;
    label: string;
    cableSpec: string;
    domain: ElectricalDomain;
    layerId: string;
    points: Array<{ x: number; y: number }>;
}

export interface CableLengthSummaryRow {
    cableSpec: string;
    domain: ElectricalDomain;
    totalMeters: number;
    segmentsCount: number;
}

export interface ImportedVectors {
    sourceFilename: string;
    lines: Array<{ x1: number; y1: number; x2: number; y2: number; layer?: string }>;
    circles: Array<{ cx: number; cy: number; r: number; layer?: string }>;
    texts: Array<{ x: number; y: number; text: string; size?: number; layer?: string }>;
}

export interface ArchitectureData {
    pixelsPerMeter: number;
    underlay?: UnderlayConfig | null;
    importedVectors?: ImportedVectors | null;
    walls: WallElement[];
    rooms: RoomElement[];
    openings: OpeningElement[];
}

export interface DiagramDocument {
    schemaVersion: '1.0';
    mode: DiagramMode;
    metadata: {
        title: string;
        drawingNumber: string;
        revision: string;
        standard: string;
        scale: string;
        unit: 'mm' | 'm';
        gridSize: number;
        pageFormat: 'A4' | 'A3' | 'A2';
        orientation: 'landscape' | 'portrait';
    };
    layers: Layer[];
    nodes: SchematicNode[];
    wires: WireConnection[];
    cableRuns: CableRunPath[];
    annotations: AnnotationItem[];
    architecture: ArchitectureData;
}

export interface StudyCheckContext {
    installedPvKwp?: number | null;
    batteryBusVoltageV?: number | null;
    batteryEnergyKwh?: number | null;
    buildingNominalVoltageV?: number | null;
    buildingPhaseType?: 'single_phase' | 'three_phase' | null;
}

export interface NetlistWarning {
    code: string;
    severity?: 'error' | 'warning';
    message: string;
    wireId?: string;
    nodeId?: string;
}

export interface NetlistReport {
    connections: Array<{
        wireId: string;
        from: string;
        to: string;
        domain: ElectricalDomain;
        cableSpec: string;
        label?: string;
        lengthPx: number;
        lengthM: number;
    }>;
    cableTotals: CableLengthSummaryRow[];
    warnings: NetlistWarning[];
}

export interface BomRow {
    symbolType: string;
    name: string;
    category: string;
    quantity: number;
    designations: string[];
}
