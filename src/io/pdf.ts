import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Piece } from '../core/types';

let loading: Promise<typeof import('pdfjs-dist')> | null = null;
const pdfjs = () => loading ??= import('pdfjs-dist');

export interface PdfTextData { pageCount: number; text: string; encrypted: boolean }
export async function readPdfText(data: Uint8Array): Promise<PdfTextData> {
  const { getDocument } = await pdfjs();
  try {
    const doc = await getDocument({ data: data.slice(), useSystemFonts: true }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const text = await (await doc.getPage(i)).getTextContent();
      pages.push(text.items.map((x) => 'str' in x ? x.str : '').join(' '));
    }
    return { pageCount: doc.numPages, text: pages.join('\n'), encrypted: false };
  } catch (e) {
    if (e instanceof Error && /password/i.test(e.name + e.message)) return { pageCount: 0, text: '', encrypted: true };
    throw e;
  }
}

/** Cross-check only: textual evidence is attached; OMR notes are never overwritten by it. */
export function crossCheckText(piece: Piece, info: PdfTextData): Piece {
  const text = info.text.replace(/\s+/g, ' ').trim();
  const title = piece.title === 'Untitled score' ? text.split(/\s{2,}|\n/)[0]?.slice(0, 120) : piece.title;
  return { ...piece, title: title || piece.title, sourcePdf: `${info.pageCount} pages; embedded text ${text.length ? 'available' : 'not available (probably scanned)'}` };
}

export async function renderPdfPage(data: Uint8Array, page: number, canvas: HTMLCanvasElement): Promise<void> {
  const { getDocument } = await pdfjs();
  const doc: PDFDocumentProxy = await getDocument({ data: data.slice() }).promise;
  const p = await doc.getPage(Math.max(1, Math.min(doc.numPages, page)));
  const viewport = p.getViewport({ scale: 1.5 });
  canvas.width = viewport.width; canvas.height = viewport.height;
  await p.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
}
