import { getSymbolDefinition } from '../symbols/iecLibrary';
import { runExtendedSchematicChecks } from './validation';
import type {
    BomRow,
    CableLengthSummaryRow,
    CableRunPath,
    DiagramDocument,
    DiagramMode,
    ElectricalDomain,
    NetlistReport,
    PortDefinition,
    SchematicNode,
    StudyCheckContext,
    WallElement,
} from './types';

export const PIXELS_PER_METER = 40; // 40 px = 1.0 m in architectural mode

export function uid(prefix: string): string {
    return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function snapToGrid(value: number, gridSize: number, enabled = true): number {
    if (!enabled || gridSize <= 1) return Math.round(value);
    return Math.round(value / gridSize) * gridSize;
}

export function createEmptyDocument(mode: DiagramMode, title: string): DiagramDocument {
    return {
        schemaVersion: '1.0',
        mode,
        metadata: {
            title,
            drawingNumber: 'SC-DRW-01',
            revision: 'v1',
            standard: 'IEC',
            scale: mode === 'architectural_plan' ? '1:50' : '1:1',
            unit: mode === 'architectural_plan' ? 'm' : 'mm',
            gridSize: 20,
            pageFormat: 'A3',
            orientation: 'landscape',
        },
        layers: [
            { id: 'layer-arch', name: 'Architecture (Murs/Pièces)', visible: true, locked: false, color: '#52606D', kind: 'architecture' },
            { id: 'layer-pv', name: 'Photovoltaïque DC', visible: true, locked: false, color: '#C4680E', kind: 'pv' },
            { id: 'layer-elec', name: 'Puissance & Distribution AC', visible: true, locked: false, color: '#0D5C75', kind: 'electrical' },
            { id: 'layer-cmd', name: 'Commande & Moteurs', visible: true, locked: false, color: '#1D63B8', kind: 'control' },
            { id: 'layer-ann', name: 'Annotations & Cotes', visible: true, locked: false, color: '#15222E', kind: 'annotations' },
        ],
        nodes: [],
        wires: [],
        cableRuns: [],
        annotations: [],
        architecture: {
            pixelsPerMeter: PIXELS_PER_METER,
            underlay: null,
            importedVectors: null,
            walls: [],
            rooms: [],
            openings: [],
        },
    };
}

export function normalizeDocument(raw: Partial<DiagramDocument>, fallbackTitle = 'Schéma'): DiagramDocument {
    const base = createEmptyDocument(raw.mode ?? 'single_line', raw.metadata?.title ?? fallbackTitle);
    return {
        ...base,
        ...raw,
        metadata: { ...base.metadata, ...(raw.metadata ?? {}) },
        layers: Array.isArray(raw.layers) && raw.layers.length > 0 ? raw.layers : base.layers,
        nodes: Array.isArray(raw.nodes) ? raw.nodes : [],
        wires: Array.isArray(raw.wires) ? raw.wires : [],
        cableRuns: Array.isArray(raw.cableRuns) ? raw.cableRuns : [],
        annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
        architecture: {
            pixelsPerMeter:
                typeof raw.architecture?.pixelsPerMeter === 'number' && raw.architecture.pixelsPerMeter > 0
                    ? raw.architecture.pixelsPerMeter
                    : PIXELS_PER_METER,
            underlay: raw.architecture?.underlay ?? null,
            importedVectors: raw.architecture?.importedVectors ?? null,
            walls: Array.isArray(raw.architecture?.walls) ? raw.architecture.walls : [],
            rooms: Array.isArray(raw.architecture?.rooms) ? raw.architecture.rooms : [],
            openings: Array.isArray(raw.architecture?.openings) ? raw.architecture.openings : [],
        },
    };
}

export function nextDesignation(nodes: SchematicNode[], prefix: string): string {
    const regex = new RegExp(`^${prefix}(\\d+)$`);
    let maxNum = 0;
    for (const n of nodes) {
        const match = n.designation.match(regex);
        if (match) {
            maxNum = Math.max(maxNum, parseInt(match[1], 10));
        }
    }
    return `${prefix}${maxNum + 1}`;
}

export function getPortWorldPosition(
    node: SchematicNode,
    port: PortDefinition
): { x: number; y: number } {
    const def = getSymbolDefinition(node.symbolType);
    const w = def?.width ?? 60;
    const h = def?.height ?? 60;
    const cx = w / 2;
    const cy = h / 2;
    const dx = port.x - cx;
    const dy = port.y - cy;

    let rx = dx;
    let ry = dy;
    if (node.rotation === 90) {
        rx = -dy;
        ry = dx;
    } else if (node.rotation === 180) {
        rx = -dx;
        ry = -dy;
    } else if (node.rotation === 270) {
        rx = dy;
        ry = -dx;
    }

    return {
        x: Math.round(node.x + cx + rx),
        y: Math.round(node.y + cy + ry),
    };
}

export function computeOrthogonalPoints(
    p1: { x: number; y: number },
    p2: { x: number; y: number }
): Array<{ x: number; y: number }> {
    const midX = Math.round((p1.x + p2.x) / 2);
    return [p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2];
}

export function addNodeToDocument(
    doc: DiagramDocument,
    symbolType: string,
    x: number,
    y: number,
    snap = true
): { doc: DiagramDocument; node: SchematicNode } {
    const def = getSymbolDefinition(symbolType);
    if (!def) {
        throw new Error(`Symbole inconnu : ${symbolType}`);
    }
    const designation = nextDesignation(doc.nodes, def.prefix);
    const node: SchematicNode = {
        id: uid('node'),
        symbolType: def.type,
        designation,
        label: def.name,
        x: snapToGrid(x, doc.metadata.gridSize, snap),
        y: snapToGrid(y, doc.metadata.gridSize, snap),
        rotation: 0,
        layerId: def.defaultLayerId,
        props: { ...def.defaultProps },
    };

    return {
        doc: { ...doc, nodes: [...doc.nodes, node] },
        node,
    };
}

export function duplicateNodeInDocument(
    doc: DiagramDocument,
    nodeId: string,
    offsetPx = 40
): { doc: DiagramDocument; node: SchematicNode | null } {
    const src = doc.nodes.find((n) => n.id === nodeId);
    if (!src) return { doc, node: null };
    const def = getSymbolDefinition(src.symbolType);
    const prefix = def?.prefix ?? 'EL';
    const copy: SchematicNode = {
        ...src,
        id: uid('node'),
        designation: nextDesignation(doc.nodes, prefix),
        x: src.x + offsetPx,
        y: src.y + offsetPx,
        props: { ...src.props },
    };
    return {
        doc: { ...doc, nodes: [...doc.nodes, copy] },
        node: copy,
    };
}

export function rotateNode90(doc: DiagramDocument, nodeId: string): DiagramDocument {
    return {
        ...doc,
        nodes: doc.nodes.map((n) =>
            n.id === nodeId
                ? { ...n, rotation: (((n.rotation + 90) % 360) as 0 | 90 | 180 | 270) }
                : n
        ),
    };
}

export function alignSelectedNodes(
    doc: DiagramDocument,
    nodeIds: string[],
    direction: 'left' | 'top' | 'centerX' | 'centerY'
): DiagramDocument {
    if (nodeIds.length < 2) return doc;
    const selected = doc.nodes.filter((n) => nodeIds.includes(n.id));
    if (selected.length < 2) return doc;

    const minX = Math.min(...selected.map((n) => n.x));
    const minY = Math.min(...selected.map((n) => n.y));
    const avgX = Math.round(selected.reduce((s, n) => s + n.x, 0) / selected.length);
    const avgY = Math.round(selected.reduce((s, n) => s + n.y, 0) / selected.length);

    return {
        ...doc,
        nodes: doc.nodes.map((n) => {
            if (!nodeIds.includes(n.id)) return n;
            if (direction === 'left') return { ...n, x: minX };
            if (direction === 'top') return { ...n, y: minY };
            if (direction === 'centerX') return { ...n, x: avgX };
            return { ...n, y: avgY };
        }),
    };
}

export function connectNodePorts(
    doc: DiagramDocument,
    fromNodeId: string,
    fromPortId: string,
    toNodeId: string,
    toPortId: string
): DiagramDocument {
    if (fromNodeId === toNodeId && fromPortId === toPortId) return doc;
    const fromNode = doc.nodes.find((n) => n.id === fromNodeId);
    const fromDef = fromNode ? getSymbolDefinition(fromNode.symbolType) : undefined;
    const fromPort = fromDef?.ports.find((p) => p.id === fromPortId);
    const domain: ElectricalDomain = fromPort?.domain ?? 'AC_3P';

    const wire = {
        id: uid('wire'),
        fromNodeId,
        fromPortId,
        toNodeId,
        toPortId,
        layerId: domain === 'DC' ? 'layer-pv' : domain === 'CONTROL' ? 'layer-cmd' : 'layer-elec',
        domain,
        cableSpec: domain === 'DC' ? '2x6 mm² H1Z2Z2-K' : domain === 'PE' ? '1x16 mm² V/J' : '3G2.5 mm² Cu XLPE',
        label: fromPort?.polarity ? `${fromPort.polarity}` : '',
    };

    return {
        ...doc,
        wires: [...doc.wires, wire],
    };
}

export function deleteNodeAndWires(doc: DiagramDocument, nodeId: string): DiagramDocument {
    return {
        ...doc,
        nodes: doc.nodes.filter((n) => n.id !== nodeId),
        wires: doc.wires.filter((w) => w.fromNodeId !== nodeId && w.toNodeId !== nodeId),
    };
}

export function wallLengthMeters(wall: WallElement, pixelsPerMeter = PIXELS_PER_METER): number {
    const px = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
    return Math.round((px / Math.max(0.1, pixelsPerMeter)) * 100) / 100;
}

export function roomAreaSqMeters(widthPx: number, heightPx: number, pixelsPerMeter = PIXELS_PER_METER): number {
    const ppm = Math.max(0.1, pixelsPerMeter);
    return Math.round((widthPx / ppm) * (heightPx / ppm) * 100) / 100;
}

export function computeCalibratedPixelsPerMeter(
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    realDistanceMeters: number
): number {
    const pxDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (pxDist <= 0 || realDistanceMeters <= 0) {
        throw new Error('Distance en pixels et distance réelle doivent être strictement positives.');
    }
    return Math.round((pxDist / realDistanceMeters) * 1000) / 1000;
}

export function cableRunLengthMeters(run: CableRunPath, pixelsPerMeter = PIXELS_PER_METER): number {
    let totalPx = 0;
    for (let i = 1; i < run.points.length; i++) {
        totalPx += Math.hypot(run.points[i].x - run.points[i - 1].x, run.points[i].y - run.points[i - 1].y);
    }
    return Math.round((totalPx / Math.max(0.1, pixelsPerMeter)) * 100) / 100;
}

export function buildNetlistAndValidate(
    doc: DiagramDocument,
    studyContext?: StudyCheckContext | null
): NetlistReport {
    const connections: NetlistReport['connections'] = [];
    const cableMap = new Map<string, CableLengthSummaryRow>();
    const ppm = Math.max(0.1, doc.architecture.pixelsPerMeter || PIXELS_PER_METER);

    const addCableMetric = (spec: string, domain: ElectricalDomain, meters: number) => {
        const cleanSpec = spec.trim() || `Câble ${domain}`;
        const key = `${domain}::${cleanSpec}`;
        const existing = cableMap.get(key);
        if (existing) {
            existing.totalMeters = Math.round((existing.totalMeters + meters) * 100) / 100;
            existing.segmentsCount += 1;
        } else {
            cableMap.set(key, {
                cableSpec: cleanSpec,
                domain,
                totalMeters: Math.round(meters * 100) / 100,
                segmentsCount: 1,
            });
        }
    };

    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    for (const wire of doc.wires) {
        const fromNode = nodeMap.get(wire.fromNodeId);
        const toNode = nodeMap.get(wire.toNodeId);
        if (!fromNode || !toNode) continue;

        const fromDef = getSymbolDefinition(fromNode.symbolType);
        const toDef = getSymbolDefinition(toNode.symbolType);
        const fromPort = fromDef?.ports.find((p) => p.id === wire.fromPortId);
        const toPort = toDef?.ports.find((p) => p.id === wire.toPortId);

        if (fromPort && toPort) {
            const p1 = getPortWorldPosition(fromNode, fromPort);
            const p2 = getPortWorldPosition(toNode, toPort);
            const pts = computeOrthogonalPoints(p1, p2);
            let lengthPx = 0;
            for (let i = 1; i < pts.length; i++) {
                lengthPx += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
            }
            const lengthM = Math.round((lengthPx / ppm) * 100) / 100;

            connections.push({
                wireId: wire.id,
                from: `${fromNode.designation}.${fromPort.label}`,
                to: `${toNode.designation}.${toPort.label}`,
                domain: wire.domain,
                cableSpec: wire.cableSpec,
                label: wire.label || undefined,
                lengthPx: Math.round(lengthPx),
                lengthM,
            });
            addCableMetric(wire.cableSpec, wire.domain, lengthM);
        }
    }

    for (const run of doc.cableRuns ?? []) {
        const meters = cableRunLengthMeters(run, ppm);
        if (meters > 0) {
            addCableMetric(run.cableSpec, run.domain, meters);
        }
    }

    const warnings = runExtendedSchematicChecks(doc, studyContext);

    return {
        connections,
        cableTotals: Array.from(cableMap.values()),
        warnings,
    };
}

export function extractBom(doc: DiagramDocument): BomRow[] {
    const map = new Map<string, BomRow>();

    for (const node of doc.nodes) {
        const def = getSymbolDefinition(node.symbolType);
        const existing = map.get(node.symbolType);
        if (existing) {
            existing.quantity += 1;
            existing.designations.push(node.designation);
        } else {
            map.set(node.symbolType, {
                symbolType: node.symbolType,
                name: def?.name ?? node.symbolType,
                category: def?.category ?? 'other',
                quantity: 1,
                designations: [node.designation],
            });
        }
    }

    return Array.from(map.values()).sort((a, b) => a.category.localeCompare(b.category));
}
