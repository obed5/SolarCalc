import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function inspectPdfPageCount(file: File): Promise<number> {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    const count = pdf.numPages;
    await loadingTask.destroy();
    return count;
}

export async function renderPdfPageToPngFile(
    file: File,
    pageNumber = 1,
    renderScale = 2.0
): Promise<{ pngFile: File; width: number; height: number }> {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    const safePage = Math.max(1, Math.min(pageNumber, pdf.numPages));
    const page = await pdf.getPage(safePage);

    const viewport = page.getViewport({ scale: renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const context = canvas.getContext('2d');
    if (!context) {
        await loadingTask.destroy();
        throw new Error('Contexte Canvas 2D indisponible pour le rendu PDF.');
    }

    await page.render({
        canvasContext: context,
        viewport,
        canvas,
    }).promise;

    await loadingTask.destroy();

    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Échec de conversion PNG de la page PDF.'))),
            'image/png',
            0.95
        );
    });

    const baseName = file.name.replace(/\.pdf$/i, '');
    const pngFile = new File([blob], `${baseName}_p${safePage}.png`, { type: 'image/png' });

    return {
        pngFile,
        width: canvas.width,
        height: canvas.height,
    };
}
