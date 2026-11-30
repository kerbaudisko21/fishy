import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parsePdfDate, type PdfFacts } from './pdf-traces';

/**
 * PDFs come from strangers, so pdf.js runs locked down: no compiled code from the file
 * (isEvalSupported: false, the hardening for CVE-2024-4367-style font bugs) and no XFA forms,
 * which pdf.js would turn into HTML.
 */
const LOCKED = { isEvalSupported: false, enableXfa: false } as const;

/** Reads what a PDF says about itself, on the laptop with pdf.js: its edit dates and producer. Nothing is uploaded. */
export async function readPdfFacts(data: ArrayBuffer): Promise<PdfFacts> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  // pdf.js 6 closes a document through its loading task.
  const task = pdfjs.getDocument({ data: new Uint8Array(data), ...LOCKED });
  const doc = await task.promise;
  try {
    const { info } = (await doc.getMetadata()) as unknown as { info: Record<string, string | undefined> };
    return {
      created: parsePdfDate(info.CreationDate),
      modified: parsePdfDate(info.ModDate),
      producer: [info.Producer, info.Creator].filter(Boolean).join(' · ') || undefined,
    };
  } finally {
    await task.destroy();
  }
}

/**
 * The first page as a PNG, drawn on the laptop, so Gemini can look at the document the way a person
 * does (a pasted logo, one line in another font). Takes a copy of the bytes: pdf.js may detach them.
 */
export async function renderFirstPage(data: ArrayBuffer, maxSide = 1400): Promise<Blob> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), ...LOCKED });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, maxSide / Math.max(base.width, base.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The page could not be drawn.'))), 'image/png'));
  } finally {
    await task.destroy();
  }
}
