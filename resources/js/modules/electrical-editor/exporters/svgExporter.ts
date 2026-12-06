import {
    cableRunLengthMeters,
    computeOrthogonalPoints,
    getPortWorldPosition,
    PIXELS_PER_METER,
    roomAreaSqMeters,
    wallLengthMeters,
} from '../core/engine';
import type { DiagramDocument, ElectricalDomain } from '../core/types';
import { getSymbolDefinition } from '../symbols/iecLibrary';

function esc(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function domainStrokeColor(domain: ElectricalDomain): string {
    switch (domain) {
        case 'DC':
            return '#C4680E';
        case 'PE':
            return '#18794E';
        case 'CONTROL':
            return '#1D63B8';
        default:
            return '#0D5C75';
    }
}

export function exportDocumentToSvg(doc: DiagramDocument, includeTitleBlock = true): string {
    const width = 1200;
    const height = 760;
    const visibleLayerIds = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
    const ppm = Math.max(0.1, doc.architecture.pixelsPerMeter || PIXELS_PER_METER);

    const parts: string[] = [];
    parts.push(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff;font-family:Public Sans,DejaVu Sans,Arial,sans-serif;">`
    );

    // Subtle border frame with copper accent top hairline
    parts.push(`<rect x="8" y="8" width="${width - 16}" height="${height - 16}" fill="#ffffff" stroke="#15222E" stroke-width="1.5"/>`);
    parts.push(`<line x1="8" y1="9.5" x2="${width - 8}" y2="9.5" stroke="#C4680E" stroke-width="3"/>`);

    // 0. Architectural underlay raster image (if visible & enabled for export)
    const underlay = doc.architecture.underlay;
    if (underlay && underlay.visible && underlay.includeInExport && underlay.url) {
        const ucx = underlay.x + underlay.width / 2;
        const ucy = underlay.y + underlay.height / 2;
        const uRot = underlay.rotationDeg ? ` transform="rotate(${underlay.rotationDeg} ${ucx} ${ucy})"` : '';
        parts.push(
            `<image href="${esc(underlay.url)}" x="${underlay.x}" y="${underlay.y}" width="${underlay.width}" height="${underlay.height}" opacity="${underlay.opacity}" preserveAspectRatio="none"${uRot}/>`
        );
    }

    // 0b. Imported DXF background vectors
    const imported = doc.architecture.importedVectors;
    if (imported && visibleLayerIds.has('layer-arch')) {
        parts.push('<g id="imported-dxf" stroke="#52606D" stroke-width="0.9" fill="none" opacity="0.85">');
        for (const l of imported.lines) {
            parts.push(`<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}"/>`);
        }
        for (const c of imported.circles) {
            parts.push(`<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}"/>`);
        }
        for (const t of imported.texts) {
            parts.push(
                `<text x="${t.x}" y="${t.y}" font-size="${Math.max(8, Math.min(18, t.size ?? 10))}" fill="#52606D" stroke="none">${esc(t.text)}</text>`
            );
        }
        parts.push('</g>');
    }

    // 1. Architecture rooms & walls
    parts.push('<g id="architecture">');
    for (const room of doc.architecture.rooms) {
        if (!visibleLayerIds.has(room.layerId)) continue;
        const area = roomAreaSqMeters(room.width, room.height, ppm);
        parts.push(
            `<rect x="${room.x}" y="${room.y}" width="${room.width}" height="${room.height}" fill="#F5F4EF" stroke="#B8B4A6" stroke-width="1"/>`
        );
        parts.push(
            `<text x="${room.x + room.width / 2}" y="${room.y + room.height / 2}" text-anchor="middle" font-size="11" font-weight="600" fill="#15222E">${esc(room.name)} (${area} m²)</text>`
        );
    }

    for (const wall of doc.architecture.walls) {
        if (!visibleLayerIds.has(wall.layerId)) continue;
        const lenM = wallLengthMeters(wall, ppm);
        const mx = (wall.x1 + wall.x2) / 2;
        const my = (wall.y1 + wall.y2) / 2;
        parts.push(
            `<line x1="${wall.x1}" y1="${wall.y1}" x2="${wall.x2}" y2="${wall.y2}" stroke="#15222E" stroke-width="6" stroke-linecap="square"/>`
        );
        parts.push(
            `<text x="${mx}" y="${my - 8}" text-anchor="middle" font-size="9" fill="#52606D">${lenM} m</text>`
        );
    }

    for (const op of doc.architecture.openings) {
        if (!visibleLayerIds.has(op.layerId)) continue;
        const wall = doc.architecture.walls.find((w) => w.id === op.wallId);
        if (!wall) continue;
        const ox = wall.x1 + (wall.x2 - wall.x1) * op.offsetRatio;
        const oy = wall.y1 + (wall.y2 - wall.y1) * op.offsetRatio;
        const color = op.type === 'door' ? '#C4680E' : '#1D63B8';
        parts.push(`<circle cx="${ox}" cy="${oy}" r="7" fill="#ffffff" stroke="${color}" stroke-width="2"/>`);
    }
    parts.push('</g>');

    // 2. Wires with conductor annotations
    parts.push('<g id="wires">');
    for (const wire of doc.wires) {
        if (!visibleLayerIds.has(wire.layerId)) continue;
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
        const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
        const stroke = domainStrokeColor(wire.domain);
        const dash = wire.domain === 'PE' ? ' stroke-dasharray="6,3"' : '';
        parts.push(`<polyline points="${poly}" fill="none" stroke="${stroke}" stroke-width="2"${dash}/>`);

        const mid = pts[1];
        const caption = [wire.label, wire.cableSpec].filter(Boolean).join(' · ');
        if (caption) {
            parts.push(
                `<text x="${mid.x + 4}" y="${mid.y - 4}" font-size="8.5" fill="#15222E">${esc(caption)}</text>`
            );
        }
    }
    parts.push('</g>');

    // 2b. Multi-segment cable runs
    parts.push('<g id="cable-runs">');
    for (const run of doc.cableRuns ?? []) {
        if (!visibleLayerIds.has(run.layerId) || run.points.length < 2) continue;
        const poly = run.points.map((p) => `${p.x},${p.y}`).join(' ');
        const stroke = domainStrokeColor(run.domain);
        const meters = cableRunLengthMeters(run, ppm);
        const mid = run.points[Math.floor(run.points.length / 2)];
        parts.push(
            `<polyline points="${poly}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-dasharray="7,4"/>`
        );
        parts.push(
            `<text x="${mid.x + 5}" y="${mid.y - 5}" font-size="8.5" font-weight="600" fill="${stroke}">${esc(run.label || run.cableSpec)} (${meters.toFixed(1)} m)</text>`
        );
    }
    parts.push('</g>');

    // 3. Nodes / Symbols
    parts.push('<g id="nodes">');
    for (const node of doc.nodes) {
        if (!visibleLayerIds.has(node.layerId)) continue;
        const def = getSymbolDefinition(node.symbolType);
        if (!def) continue;
        const cx = def.width / 2;
        const cy = def.height / 2;
        parts.push(
            `<g transform="translate(${node.x},${node.y}) rotate(${node.rotation} ${cx} ${cy})">`
        );
        for (const p of def.primitives) {
            if (p.kind === 'rect') {
                parts.push(
                    `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${p.fill ?? '#ffffff'}" stroke="${p.stroke ?? '#15222E'}" stroke-width="1.5"/>`
                );
            } else if (p.kind === 'line') {
                const dash = p.dash ? ' stroke-dasharray="4,2"' : '';
                parts.push(
                    `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${p.stroke ?? '#15222E'}" stroke-width="1.5"${dash}/>`
                );
            } else if (p.kind === 'circle') {
                parts.push(
                    `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="${p.fill ?? '#ffffff'}" stroke="${p.stroke ?? '#15222E'}" stroke-width="1.5"/>`
                );
            } else if (p.kind === 'text') {
                parts.push(
                    `<text x="${p.x}" y="${p.y}" font-size="${p.size ?? 10}" text-anchor="${p.anchor ?? 'start'}" font-weight="700" fill="#15222E">${esc(p.text)}</text>`
                );
            }
        }
        parts.push('</g>');
        parts.push(
            `<text x="${node.x + def.width / 2}" y="${node.y - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="#15222E">${esc(node.designation)}</text>`
        );
        const primaryProp = Object.values(node.props).slice(0, 2).join(' · ');
        if (primaryProp) {
            parts.push(
                `<text x="${node.x + def.width / 2}" y="${node.y + def.height + 13}" text-anchor="middle" font-size="8.5" fill="#52606D">${esc(primaryProp)}</text>`
            );
        }
    }
    parts.push('</g>');

    // 4. Annotations
    parts.push('<g id="annotations">');
    for (const ann of doc.annotations) {
        if (!visibleLayerIds.has(ann.layerId)) continue;
        parts.push(
            `<text x="${ann.x}" y="${ann.y}" font-size="${ann.fontSize}" fill="#15222E">${esc(ann.text)}</text>`
        );
    }
    parts.push('</g>');

    // 5. IEC Technical Title Block (Cartouche)
    if (includeTitleBlock) {
        parts.push('<g id="title-block">');
        parts.push(`<rect x="${width - 420}" y="${height - 82}" width="404" height="66" fill="#F5F4EF" stroke="#15222E" stroke-width="1.2"/>`);
        parts.push(`<line x1="${width - 420}" y1="${height - 80.5}" x2="${width - 16}" y2="${height - 80.5}" stroke="#C4680E" stroke-width="2.5"/>`);
        parts.push(`<text x="${width - 408}" y="${height - 62}" font-size="11" font-weight="700" fill="#15222E">${esc(doc.metadata.title)}</text>`);
        parts.push(
            `<text x="${width - 408}" y="${height - 46}" font-size="9" fill="#52606D">Plan : ${esc(doc.metadata.drawingNumber)} · Rév. ${esc(doc.metadata.revision)} · Norme : ${esc(doc.metadata.standard)} · Échelle : ${esc(doc.metadata.scale)}</text>`
        );
        parts.push(
            `<text x="${width - 408}" y="${height - 26}" font-size="7.5" fill="#A65A0A">Aide à la conception — ne vaut pas attestation de conformité réglementaire (validation ingénieur requise).</text>`
        );
        parts.push('</g>');
    }

    parts.push('</svg>');
    return parts.join('\n');
}
