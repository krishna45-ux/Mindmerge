let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function loadPdfJS() {
  if (pdfjsPromise) return pdfjsPromise;

  pdfjsPromise = (async () => {
    const [pdfjsLib, workerModule] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
    return pdfjsLib;
  })().catch((err) => {
    pdfjsPromise = null;
    throw err;
  });

  return pdfjsPromise;
}

export async function extractTextFromPdf(arrayBuffer: ArrayBuffer): Promise<string> {
  try {
    const pdfjsLib = await loadPdfJS();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
    let text = '';

    for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const strings = content.items.map((item: any) => item.str || '');
      text += strings.join(' ') + '\n\n';
    }

    const cleaned = text.trim();
    if (cleaned) return cleaned;
  } catch (error) {
    console.error('Failed to extract text from PDF via PDF.js:', error);
  }

  return extractTextFromPdfFallback(arrayBuffer);
}

/**
 * Conservative fallback for uncompressed PDFs only.
 * Never outputs raw compressed binary bytes or Unicode replacement characters.
 */
function extractTextFromPdfFallback(arrayBuffer: ArrayBuffer): string {
  try {
    const decoder = new TextDecoder('latin1');
    const raw = decoder.decode(new Uint8Array(arrayBuffer));

    // Only inspect uncompressed PDF text blocks (BT ... ET)
    const textBlocks = raw.match(/BT[\s\S]*?ET/g);
    if (!textBlocks || textBlocks.length === 0) return '';

    const extracted: string[] = [];
    for (const block of textBlocks) {
      const matches = block.match(/\(([^()]{2,200})\)/g);
      if (!matches) continue;
      for (const m of matches) {
        const inner = m.slice(1, -1).replace(/\\([()\\])/g, '$1').trim();
        // Keep only clean printable ASCII prose/words
        if (/^[\x20-\x7E]+$/.test(inner) && /[a-zA-Z]{2,}/.test(inner)) {
          const alphaRatio = (inner.match(/[a-zA-Z0-9\s.,;:'"?!()-]/g)?.length ?? 0) / inner.length;
          if (alphaRatio > 0.85) {
            extracted.push(inner);
          }
        }
      }
    }

    const result = extracted.join(' ').replace(/\s+/g, ' ').trim();
    return result.length >= 20 ? result.substring(0, 5000) : '';
  } catch {
    return '';
  }
}
