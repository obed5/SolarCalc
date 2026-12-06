import {
    cableRunLengthMeters,
    computeOrthogonalPoints,
    getPortWorldPosition,
    PIXELS_PER_METER,
} from '../core/engine';
import type { DiagramDocument, SchematicNode } from '../core/types';
import { getSymbolDefinition } from '../symbols/iecLibrary';

const CANVAS_HEIGHT = 760;

function dxfY(y: number): number {
    return CANVAS_HEIGHT - y;
}

function dxfLine(layer: string, x1: number, y1: number, x2: number, y2: number): string {
    return [
        '0', 'LINE',
        '8', layer,
        '10', x1.toFixed(2),
        '20', dxfY(y1).toFixed(2),
        '11', x2.toFixed(2),
        '21', dxfY(y2).toFixed(2),
    ].join('\n');
}

function dxfRect(layer: string, x: number, y: number, w: number, h: number): string {
    return [
        dxfLine(layer, x, y, x + w, y),
        dxfLine(layer, x + w, y, x + w, y + h),
        dxfLine(layer, x + w, y + h, x, y + h),
        dxfLine(layer, x, y + h, x, y),
    ].join('\n');
}

function dxfCircle(layer: string, cx: number, cy: number, r: number): string {
    return [
        '0', 'CIRCLE',
        '8', layer,
        '10', cx.toFixed(2),
        '20', dxfY(cy).toFixed(2),
        '40', r.toFixed(2),
    ].join('\n');
}

function dxfText(layer: string, x: number, y: number, text: string, height = 10): string {
    return [
        '0', 'TEXT',
        '8', layer,
        '10', x.toFixed(2),
        '20', dxfY(y).toFixed(2),
        '40', height.toFixed(2),
        '1', text.replace(/\r?\n/g, ' '),
    ].join('\n');
}

function rotateLocalPoint(
    node: SchematicNode,
    lx: number,
    ly: number,
    w: number,
    h: number
): { x: number; y: number } {
    const cx = w / 2;
    const cy = h / 2;
    const dx = lx - cx;
    const dy = ly - cy;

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

    return { x: node.x + cx + rx, y: node.y + cy + ry };
}

/**
 * Generates an AutoCAD R12 (AC1009) ASCII DXF with accurate 90°/180°/270° node rotation.
 */
export function exportDocumentToDxf(doc: DiagramDocument): string {
    const entities: string[] = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
    const layerName = (id: string) =>
        (doc.layers.find((l) => l.id === id)?.kind ?? 'ELECTRICAL').toUpperCase();

    // Drawing frame
    entities.push(dxfRect('FRAME', 10, 10, 1180, 740));
    entities.push(
        dxfText(
            'FRAME',
            24,
            742,
            `${doc.metadata.drawingNumber} - ${doc.metadata.title} (${doc.metadata.revision}) - ${doc.metadata.standard}`,
            12
        )
    );

    // Imported DXF background vectors
    if (doc.architecture.importedVectors) {
        for (const l of doc.architecture.importedVectors.lines) {
            entities.push(dxfLine('IMPORTED_PLAN', l.x1, l.y1, l.x2, l.y2));
        }
        for (const c of doc.architecture.importedVectors.circles) {
            entities.push(dxfCircle('IMPORTED_PLAN', c.cx, c.cy, c.r));
        }
    }

    // Architectural rooms & walls
    for (const room of doc.architecture.rooms) {
        entities.push(dxfRect('ARCHITECTURE', room.x, room.y, room.width, room.height));
        entities.push(dxfText('ARCHITECTURE', room.x + 8, room.y + 18, room.name, 10));
    }
    for (const wall of doc.architecture.walls) {
        entities.push(dxfLine('ARCHITECTURE', wall.x1, wall.y1, wall.x2, wall.y2));
    }

    // Wires
    for (const wire of doc.wires) {
        const fromNode = nodeMap.get(wire.fromNodeId);
        const toNode = nodeMap.get(wire.toNodeId);
        if (!fromNode || !toNode) continue;
        const fromPort = getSymbolDefinition(fromNode.symbolType)?.ports.find((p) => p.id === wire.fromPortId);
        const toPort = getSymbolDefinition(toNode.symbolType)?.ports.find((p) => p.id === wire.toPortId);
        if (!fromPort || !toPort) continue;

        const pts = computeOrthogonalPoints(
            getPortWorldPosition(fromNode, fromPort),
            getPortWorldPosition(toNode, toPort)
        );
        const layer = layerName(wire.layerId);
        for (let i = 0; i < pts.length - 1; i++) {
            entities.push(dxfLine(layer, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y));
        }
        const mid = pts[1];
        const caption = [wire.label, wire.cableSpec].filter(Boolean).join(' · ');
        if (caption) {
            entities.push(dxfText('ANNOTATIONS', mid.x + 4, mid.y - 4, caption, 8));
        }
    }

    // Multi-segment cable runs
    const ppm = Math.max(0.1, doc.architecture.pixelsPerMeter || PIXELS_PER_METER);
    for (const run of doc.cableRuns ?? []) {
        if (run.points.length < 2) continue;
        const layer = layerName(run.layerId);
        for (let i = 0; i < run.points.length - 1; i++) {
            entities.push(
                dxfLine(layer, run.points[i].x, run.points[i].y, run.points[i + 1].x, run.points[i + 1].y)
            );
        }
        const mid = run.points[Math.floor(run.points.length / 2)];
        const meters = cableRunLengthMeters(run, ppm);
        entities.push(
            dxfText('ANNOTATIONS', mid.x + 4, mid.y - 4, `${run.label || run.cableSpec} (${meters.toFixed(1)} m)`, 8)
        );
    }

    // Symbols (with accurate 90/180/270° rotation applied)
    for (const node of doc.nodes) {
        const def = getSymbolDefinition(node.symbolType);
        if (!def) continue;
        const layer = layerName(node.layerId);

        for (const p of def.primitives) {
            if (p.kind === 'rect') {
                const c1 = rotateLocalPoint(node, p.x, p.y, def.width, def.height);
                const c2 = rotateLocalPoint(node, p.x + p.w, p.y, def.width, def.height);
                const c3 = rotateLocalPoint(node, p.x + p.w, p.y + p.h, def.width, def.height);
                const c4 = rotateLocalPoint(node, p.x, p.y + p.h, def.width, def.height);
                entities.push(dxfLine(layer, c1.x, c1.y, c2.x, c2.y));
                entities.push(dxfLine(layer, c2.x, c2.y, c3.x, c3.y));
                entities.push(dxfLine(layer, c3.x, c3.y, c4.x, c4.y));
                entities.push(dxfLine(layer, c4.x, c4.y, c1.x, c1.y));
            } else if (p.kind === 'line') {
                const p1 = rotateLocalPoint(node, p.x1, p.y1, def.width, def.height);
                const p2 = rotateLocalPoint(node, p.x2, p.y2, def.width, def.height);
                entities.push(dxfLine(layer, p1.x, p1.y, p2.x, p2.y));
            } else if (p.kind === 'circle') {
                const center = rotateLocalPoint(node, p.cx, p.cy, def.width, def.height);
                entities.push(dxfCircle(layer, center.x, center.y, p.r));
            }
        }
        entities.push(dxfText('ANNOTATIONS', node.x, node.y - 6, node.designation, 9));
    }

    // Annotations
    for (const ann of doc.annotations) {
        entities.push(dxfText('ANNOTATIONS', ann.x, ann.y, ann.text, ann.fontSize));
    }

    return [
        '0', 'SECTION',
        '2', 'HEADER',
        '9', '$ACADVER',
        '1', 'AC1009',
        '0', 'ENDSEC',
        '0', 'SECTION',
        '2', 'ENTITIES',
        ...entities,
        '0', 'ENDSEC',
        '0', 'EOF',
    ].join('\n');
}
