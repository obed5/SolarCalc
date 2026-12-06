import { exportDocumentToSvg } from './svgExporter';
import type { DiagramDocument } from '../core/types';

/**
 * Renders the vector SVG schematic onto an offscreen 2x high-DPI canvas and downloads a PNG image.
 */
export async function exportDocumentToPng(
    doc: DiagramDocument,
    filename: string,
    scale = 2
): Promise<void> {
    const svg = exportDocumentToSvg(doc, true);
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Impossible de rastériser le schéma en PNG.'));
            image.src = url;
        });

        const width = 1200 * scale;
        const height = 760 * scale;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Contexte Canvas 2D indisponible.');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
        link.click();
    } finally {
        URL.revokeObjectURL(url);
    }
}
