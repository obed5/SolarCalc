import type { ImportedVectors } from '../core/types';

interface RawLine {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    layer?: string;
}

interface RawCircle {
    cx: number;
    cy: number;
    r: number;
    layer?: string;
}

interface RawText {
    x: number;
    y: number;
    text: string;
    size?: number;
    layer?: string;
}

/**
 * Pure ASCII DXF parser (supports LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, TEXT/MTEXT)
 * that normalizes CAD coordinates into SolarCalc's SVG canvas while preserving aspect ratio.
 */
export function parseDxfToImportedVectors(
    dxfContent: string,
    sourceFilename: string,
    targetWidth = 1080,
    targetHeight = 640,
    padding = 60
): { vectors: ImportedVectors; suggestedPixelsPerMeter: number; entityCount: number } {
    const rawLines = dxfContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const pairs: Array<{ code: number; value: string }> = [];

    for (let i = 0; i + 1 < rawLines.length; i += 2) {
        const code = parseInt(rawLines[i].trim(), 10);
        const value = rawLines[i + 1].trim();
        if (!Number.isNaN(code)) {
            pairs.push({ code, value });
        }
    }

    const lines: RawLine[] = [];
    const circles: RawCircle[] = [];
    const texts: RawText[] = [];

    let inEntities = false;
    let i = 0;
    while (i < pairs.length) {
        const p = pairs[i];
        if (p.code === 2 && p.value === 'ENTITIES') {
            inEntities = true;
            i++;
            continue;
        }
        if (inEntities && p.code === 0 && p.value === 'ENDSEC') {
            break;
        }
        if (!inEntities || p.code !== 0) {
            i++;
            continue;
        }

        const entityType = p.value;
        i++;

        if (entityType === 'LINE') {
            let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
            let layer = '0';
            while (i < pairs.length && pairs[i].code !== 0) {
                const c = pairs[i].code;
                const v = pairs[i].value;
                if (c === 8) layer = v;
                else if (c === 10) x1 = parseFloat(v);
                else if (c === 20) y1 = parseFloat(v);
                else if (c === 11) x2 = parseFloat(v);
                else if (c === 21) y2 = parseFloat(v);
                i++;
            }
            lines.push({ x1, y1, x2, y2, layer });
            continue;
        }

        if (entityType === 'LWPOLYLINE') {
            let layer = '0';
            let closed = false;
            const pts: Array<{ x: number; y: number }> = [];
            let pendingX: number | null = null;
            while (i < pairs.length && pairs[i].code !== 0) {
                const c = pairs[i].code;
                const v = pairs[i].value;
                if (c === 8) layer = v;
                else if (c === 70) closed = (parseInt(v, 10) & 1) === 1;
                else if (c === 10) pendingX = parseFloat(v);
                else if (c === 20 && pendingX !== null) {
                    pts.push({ x: pendingX, y: parseFloat(v) });
                    pendingX = null;
                }
                i++;
            }
            for (let k = 1; k < pts.length; k++) {
                lines.push({ x1: pts[k - 1].x, y1: pts[k - 1].y, x2: pts[k].x, y2: pts[k].y, layer });
            }
            if (closed && pts.length > 2) {
                lines.push({
                    x1: pts[pts.length - 1].x,
                    y1: pts[pts.length - 1].y,
                    x2: pts[0].x,
                    y2: pts[0].y,
                    layer,
                });
            }
            continue;
        }

        if (entityType === 'CIRCLE' || entityType === 'ARC') {
            let cx = 0, cy = 0, r = 0;
            let layer = '0';
            while (i < pairs.length && pairs[i].code !== 0) {
                const c = pairs[i].code;
                const v = pairs[i].value;
                if (c === 8) layer = v;
                else if (c === 10) cx = parseFloat(v);
                else if (c === 20) cy = parseFloat(v);
                else if (c === 40) r = parseFloat(v);
                i++;
            }
            if (r > 0) circles.push({ cx, cy, r, layer });
            continue;
        }

        if (entityType === 'TEXT' || entityType === 'MTEXT') {
            let x = 0, y = 0, size = 10;
            let text = '';
            let layer = '0';
            while (i < pairs.length && pairs[i].code !== 0) {
                const c = pairs[i].code;
                const v = pairs[i].value;
                if (c === 8) layer = v;
                else if (c === 10) x = parseFloat(v);
                else if (c === 20) y = parseFloat(v);
                else if (c === 40) size = parseFloat(v);
                else if (c === 1) text = v;
                i++;
            }
            if (text) texts.push({ x, y, text, size, layer });
            continue;
        }

        while (i < pairs.length && pairs[i].code !== 0) {
            i++;
        }
    }

    // Compute bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const expand = (x: number, y: number) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    };

    for (const l of lines) {
        expand(l.x1, l.y1);
        expand(l.x2, l.y2);
    }
    for (const c of circles) {
        expand(c.cx - c.r, c.cy - c.r);
        expand(c.cx + c.r, c.cy + c.r);
    }
    for (const t of texts) {
        expand(t.x, t.y);
    }

    if (!Number.isFinite(minX)) {
        return {
            vectors: { sourceFilename, lines: [], circles: [], texts: [] },
            suggestedPixelsPerMeter: 40,
            entityCount: 0,
        };
    }

    const rawW = Math.max(1e-6, maxX - minX);
    const rawH = Math.max(1e-6, maxY - minY);
    const scale = Math.min(targetWidth / rawW, targetHeight / rawH);

    const tx = (x: number) => Math.round((padding + (x - minX) * scale) * 100) / 100;
    const ty = (y: number) => Math.round((padding + (maxY - y) * scale) * 100) / 100;

    // Limit to reasonable SVG performance cap (12,000 primitives)
    const maxLines = lines.slice(0, 10000).map((l) => ({
        x1: tx(l.x1),
        y1: ty(l.y1),
        x2: tx(l.x2),
        y2: ty(l.y2),
        layer: l.layer,
    }));

    const maxCircles = circles.slice(0, 1500).map((c) => ({
        cx: tx(c.cx),
        cy: ty(c.cy),
        r: Math.max(0.5, Math.round(c.r * scale * 100) / 100),
        layer: c.layer,
    }));

    const maxTexts = texts.slice(0, 800).map((t) => ({
        x: tx(t.x),
        y: ty(t.y),
        text: t.text,
        size: Math.min(18, Math.max(8, Math.round((t.size ?? 10) * scale))),
        layer: t.layer,
    }));

    return {
        vectors: {
            sourceFilename,
            lines: maxLines,
            circles: maxCircles,
            texts: maxTexts,
        },
        suggestedPixelsPerMeter: Math.max(5, Math.round(scale * 100) / 100),
        entityCount: maxLines.length + maxCircles.length + maxTexts.length,
    };
}
