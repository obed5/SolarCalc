import { computeOrthogonalPoints, getPortWorldPosition } from '../core/engine';
import type { DiagramDocument } from '../core/types';
import { getSymbolDefinition } from '../symbols/iecLibrary';

/**
 * Generates an AutoCAD R12 (AC1009) ASCII DXF file preserving layers, architectural walls,
 * rooms, electrical symbols, orthogonal wires, and designations.
 */
export function exportDocumentToDxf(doc: DiagramDocument, canvasHeight = 760): string {
    const out: string[] = [];
    const pushPair = (code: number, value: string | number) => {
        out.push(String(code), String(value));
    };

    const flipY = (y: number) => Math.round((canvasHeight - y) * 100) / 100;

    // HEADER
    pushPair(0, 'SECTION');
    pushPair(2, 'HEADER');
    pushPair(9, '$ACADVER');
    pushPair(1, 'AC1009');
    pushPair(0, 'ENDSEC');

    // TABLES (Layers)
    pushPair(0, 'SECTION');
    pushPair(2, 'TABLES');
    pushPair(0, 'TABLE');
    pushPair(2, 'LAYER');
    pushPair(70, doc.layers.length);
    const layerColorMap: Record<string, number> = {
        architecture: 7,
        pv: 2,
        electrical: 5,
        control: 6,
        annotations: 8,
    };
    for (const layer of doc.layers) {
        pushPair(0, 'LAYER');
        pushPair(2, layer.id.toUpperCase());
        pushPair(70, 0);
        pushPair(62, layerColorMap[layer.kind] ?? 7);
        pushPair(6, 'CONTINUOUS');
    }
    pushPair(0, 'ENDTAB');
    pushPair(0, 'ENDSEC');

    // ENTITIES
    pushPair(0, 'SECTION');
    pushPair(2, 'ENTITIES');

    const emitLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
        pushPair(0, 'LINE');
        pushPair(8, layer.toUpperCase());
        pushPair(10, x1);
        pushPair(20, flipY(y1));
        pushPair(11, x2);
        pushPair(21, flipY(y2));
    };

    const emitCircle = (layer: string, cx: number, cy: number, r: number) => {
        pushPair(0, 'CIRCLE');
        pushPair(8, layer.toUpperCase());
        pushPair(10, cx);
        pushPair(20, flipY(cy));
        pushPair(40, r);
    };

    const emitText = (layer: string, x: number, y: number, height: number, text: string) => {
        pushPair(0, 'TEXT');
        pushPair(8, layer.toUpperCase());
        pushPair(10, x);
        pushPair(20, flipY(y));
        pushPair(40, height);
        pushPair(1, text);
    };

    // Architecture Walls, Imported Vectors & Rooms
    if (doc.architecture.importedVectors) {
        for (const l of doc.architecture.importedVectors.lines) {
            emitLine('layer-arch', l.x1, l.y1, l.x2, l.y2);
        }
        for (const c of doc.architecture.importedVectors.circles) {
            emitCircle('layer-arch', c.cx, c.cy, c.r);
        }
        for (const t of doc.architecture.importedVectors.texts) {
            emitText('layer-arch', t.x, t.y, t.size ?? 8, t.text);
        }
    }
    for (const wall of doc.architecture.walls) {
        emitLine(wall.layerId, wall.x1, wall.y1, wall.x2, wall.y2);
    }
    for (const room of doc.architecture.rooms) {
        emitLine(room.layerId, room.x, room.y, room.x + room.width, room.y);
        emitLine(room.layerId, room.x + room.width, room.y, room.x + room.width, room.y + room.height);
        emitLine(room.layerId, room.x + room.width, room.y + room.height, room.x, room.y + room.height);
        emitLine(room.layerId, room.x, room.y + room.height, room.x, room.y);
        emitText(room.layerId, room.x + 8, room.y + 18, 8, room.name);
    }

    // Nodes
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
    for (const node of doc.nodes) {
        const def = getSymbolDefinition(node.symbolType);
        if (!def) continue;
        for (const prim of def.primitives) {
            if (prim.kind === 'rect') {
                const x1 = node.x + prim.x;
                const y1 = node.y + prim.y;
                const x2 = x1 + prim.w;
                const y2 = y1 + prim.h;
                emitLine(node.layerId, x1, y1, x2, y1);
                emitLine(node.layerId, x2, y1, x2, y2);
                emitLine(node.layerId, x2, y2, x1, y2);
                emitLine(node.layerId, x1, y2, x1, y1);
            } else if (prim.kind === 'line') {
                emitLine(node.layerId, node.x + prim.x1, node.y + prim.y1, node.x + prim.x2, node.y + prim.y2);
            } else if (prim.kind === 'circle') {
                emitCircle(node.layerId, node.x + prim.cx, node.y + prim.cy, prim.r);
            }
        }
        emitText(node.layerId, node.x, node.y - 6, 8, node.designation);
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
        for (let i = 1; i < pts.length; i++) {
            emitLine(wire.layerId, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
        }
    }

    // Multi-segment cable runs (architectural routing along walls)
    for (const run of doc.cableRuns ?? []) {
        for (let i = 1; i < run.points.length; i++) {
            emitLine(run.layerId, run.points[i - 1].x, run.points[i - 1].y, run.points[i].x, run.points[i].y);
        }
        if (run.points.length > 0 && (run.label || run.cableSpec)) {
            emitText(run.layerId, run.points[0].x, run.points[0].y - 6, 7, run.label || run.cableSpec);
        }
    }

    // Annotations
    for (const ann of doc.annotations) {
        emitText(ann.layerId, ann.x, ann.y, ann.fontSize, ann.text);
    }

    pushPair(0, 'ENDSEC');
    pushPair(0, 'EOF');

    return out.join('\n') + '\n';
}
