import { cableRunLengthMeters, computeOrthogonalPoints, getPortWorldPosition, roomAreaSqMeters, wallLengthMeters } from '../core/engine';
import type { DiagramDocument } from '../core/types';
import { getSymbolDefinition } from '../symbols/iecLibrary';

function escapeXml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function exportDocumentToSvg(doc: DiagramDocument, width = 1200, height = 760): string {
    const visibleLayerIds = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
    const parts: string[] = [];

    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff;font-family:Inter,Arial,sans-serif;">`);
    parts.push(`<rect x="10" y="10" width="${width - 20}" height="${height - 20}" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>`);

    // 1. Architecture layer (underlay, imported DXF vectors, rooms, walls, openings)
    const ppm = doc.architecture.pixelsPerMeter || 40;
    if (visibleLayerIds.has('layer-arch')) {
        parts.push('<g id="layer-arch">');
        const underlay = doc.architecture.underlay;
        if (underlay && underlay.visible && underlay.includeInExport) {
            const rot = underlay.rotationDeg ?? 0;
            const ucx = underlay.x + underlay.width / 2;
            const ucy = underlay.y + underlay.height / 2;
            const transformAttr = rot ? ` transform="rotate(${rot} ${ucx} ${ucy})"` : '';
            parts.push(
                `<image href="${escapeXml(underlay.url)}" x="${underlay.x}" y="${underlay.y}" width="${underlay.width}" height="${underlay.height}" opacity="${underlay.opacity}" preserveAspectRatio="xMidYMid meet"${transformAttr}/>`
            );
        }
        const vec = doc.architecture.importedVectors;
        if (vec) {
            for (const l of vec.lines) {
                parts.push(`<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="#64748b" stroke-width="0.9"/>`);
            }
            for (const c of vec.circles) {
                parts.push(`<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" fill="none" stroke="#64748b" stroke-width="0.9"/>`);
            }
            for (const t of vec.texts) {
                parts.push(`<text x="${t.x}" y="${t.y}" font-size="${t.size ?? 9}" fill="#64748b">${escapeXml(t.text)}</text>`);
            }
        }
        for (const room of doc.architecture.rooms) {
            const area = roomAreaSqMeters(room.width, room.height, ppm);
            parts.push(`<rect x="${room.x}" y="${room.y}" width="${room.width}" height="${room.height}" fill="#f8fafc" fill-opacity="0.45" stroke="#94a3b8" stroke-dasharray="6,4" stroke-width="1"/>`);
            parts.push(`<text x="${room.x + room.width / 2}" y="${room.y + room.height / 2}" text-anchor="middle" font-size="11" fill="#475569">${escapeXml(room.name)} (${area} m²)</text>`);
        }
        for (const wall of doc.architecture.walls) {
            const strokeW = Math.max(4, Math.round(wall.thicknessMm / 35));
            parts.push(`<line x1="${wall.x1}" y1="${wall.y1}" x2="${wall.x2}" y2="${wall.y2}" stroke="#1e293b" stroke-width="${strokeW}" stroke-linecap="square"/>`);
            const mx = (wall.x1 + wall.x2) / 2;
            const my = (wall.y1 + wall.y2) / 2 - 8;
            parts.push(`<text x="${mx}" y="${my}" text-anchor="middle" font-size="9" fill="#64748b">${wallLengthMeters(wall, ppm)} m</text>`);
        }
        for (const op of doc.architecture.openings) {
            const wall = doc.architecture.walls.find((w) => w.id === op.wallId);
            if (!wall) continue;
            const cx = wall.x1 + (wall.x2 - wall.x1) * op.offsetRatio;
            const cy = wall.y1 + (wall.y2 - wall.y1) * op.offsetRatio;
            const color = op.type === 'door' ? '#d97706' : '#0284c7';
            parts.push(`<circle cx="${cx}" cy="${cy}" r="9" fill="#ffffff" stroke="${color}" stroke-width="2"/>`);
            parts.push(`<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="8" fill="${color}">${op.type === 'door' ? 'P' : 'F'}</text>`);
        }
        parts.push('</g>');
    }

    // 2. Wires & Multi-segment cable runs
    parts.push('<g id="layer-wires">');
    for (const wire of doc.wires) {
        if (!visibleLayerIds.has(wire.layerId)) continue;
        const fromNode = nodeMap.get(wire.fromNodeId);
        const toNode = nodeMap.get(wire.toNodeId);
        if (!fromNode || !toNode) continue;
        const fromPort = getSymbolDefinition(fromNode.symbolType)?.ports.find((p) => p.id === wire.fromPortId);
        const toPort = getSymbolDefinition(toNode.symbolType)?.ports.find((p) => p.id === wire.toPortId);
        if (!fromPort || !toPort) continue;

        const p1 = getPortWorldPosition(fromNode, fromPort);
        const p2 = getPortWorldPosition(toNode, toPort);
        const pts = computeOrthogonalPoints(p1, p2);
        const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
        const color = wire.domain === 'DC' ? '#d97706' : wire.domain === 'PE' ? '#15803d' : wire.domain === 'CONTROL' ? '#7c3aed' : '#0284c7';
        parts.push(`<polyline points="${poly}" fill="none" stroke="${color}" stroke-width="2"/>`);
        if (wire.cableSpec) {
            const mid = pts[1];
            parts.push(`<text x="${mid.x + 4}" y="${(pts[1].y + pts[2].y) / 2}" font-size="8" fill="#475569">${escapeXml(wire.cableSpec)}</text>`);
        }
    }
    for (const run of doc.cableRuns ?? []) {
        if (!visibleLayerIds.has(run.layerId) || run.points.length < 2) continue;
        const poly = run.points.map((p) => `${p.x},${p.y}`).join(' ');
        const color = run.domain === 'DC' ? '#d97706' : run.domain === 'PE' ? '#15803d' : run.domain === 'CONTROL' ? '#7c3aed' : '#0284c7';
        parts.push(`<polyline points="${poly}" fill="none" stroke="${color}" stroke-width="2.2" stroke-dasharray="6,3"/>`);
        const midPt = run.points[Math.floor(run.points.length / 2)];
        const m = cableRunLengthMeters(run, ppm);
        parts.push(`<text x="${midPt.x + 5}" y="${midPt.y - 5}" font-size="8.5" fill="${color}" font-weight="600">${escapeXml(run.label || run.cableSpec)} (${m} m)</text>`);
    }
    parts.push('</g>');

    // 3. Nodes
    parts.push('<g id="layer-nodes">');
    for (const node of doc.nodes) {
        if (!visibleLayerIds.has(node.layerId)) continue;
        const def = getSymbolDefinition(node.symbolType);
        if (!def) continue;
        const cx = def.width / 2;
        const cy = def.height / 2;
        parts.push(`<g transform="translate(${node.x},${node.y}) rotate(${node.rotation} ${cx} ${cy})">`);
        for (const prim of def.primitives) {
            if (prim.kind === 'rect') {
                parts.push(`<rect x="${prim.x}" y="${prim.y}" width="${prim.w}" height="${prim.h}" fill="${prim.fill ?? 'none'}" stroke="${prim.stroke ?? '#0f172a'}" stroke-width="1.5"/>`);
            } else if (prim.kind === 'line') {
                parts.push(`<line x1="${prim.x1}" y1="${prim.y1}" x2="${prim.x2}" y2="${prim.y2}" stroke="${prim.stroke ?? '#0f172a'}" stroke-width="1.5"${prim.dash ? ' stroke-dasharray="3,2"' : ''}/>`);
            } else if (prim.kind === 'circle') {
                parts.push(`<circle cx="${prim.cx}" cy="${prim.cy}" r="${prim.r}" fill="${prim.fill ?? 'none'}" stroke="${prim.stroke ?? '#0f172a'}" stroke-width="1.5"/>`);
            } else if (prim.kind === 'text') {
                parts.push(`<text x="${prim.x}" y="${prim.y}" font-size="${prim.size ?? 10}" text-anchor="${prim.anchor ?? 'start'}" fill="#0f172a" font-weight="600">${escapeXml(prim.text)}</text>`);
            }
        }
        parts.push('</g>');
        parts.push(`<text x="${node.x + def.width / 2}" y="${node.y - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${escapeXml(node.designation)}</text>`);
    }
    parts.push('</g>');

    // 4. Annotations
    if (visibleLayerIds.has('layer-ann')) {
        parts.push('<g id="layer-ann">');
        for (const ann of doc.annotations) {
            parts.push(`<text x="${ann.x}" y="${ann.y}" font-size="${ann.fontSize}" fill="#334155">${escapeXml(ann.text)}</text>`);
        }
        parts.push('</g>');
    }

    // 5. IEC Title Block Cartouche
    parts.push('<g id="title-block">');
    parts.push(`<rect x="${width - 340}" y="${height - 68}" width="330" height="58" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2"/>`);
    parts.push(`<text x="${width - 330}" y="${height - 48}" font-size="11" font-weight="700" fill="#0f172a">SolarCalc — ${escapeXml(doc.metadata.title)}</text>`);
    parts.push(`<text x="${width - 330}" y="${height - 32}" font-size="9" fill="#475569">Norme: ${escapeXml(doc.metadata.standard)} | Mode: ${escapeXml(doc.mode)} | Échelle: ${escapeXml(doc.metadata.scale)}</text>`);
    parts.push(`<text x="${width - 330}" y="${height - 18}" font-size="8" fill="#64748b">Schéma d'aide à l'ingénierie — Soumis à validation professionnelle</text>`);
    parts.push('</g>');

    parts.push('</svg>');
    return parts.join('\n');
}
