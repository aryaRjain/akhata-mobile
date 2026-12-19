export type PdfOrientation = 'portrait' | 'landscape';

/**
 * Exact A2 dimensions in PDF points (1 mm = 72 / 25.4 pt):
 * - Portrait: 420 mm × 594 mm -> 1190.55 × 1683.78 pt
 * - Landscape: 594 mm × 420 mm -> 1683.78 × 1190.55 pt
 */
export const A2_PORTRAIT_MM = { width: 420, height: 594 } as const;
export const A2_LANDSCAPE_MM = { width: 594, height: 420 } as const;

export const A2_PORTRAIT_PT = {
  width: 1190.55,
  height: 1683.78,
} as const;

export const A2_LANDSCAPE_PT = {
  width: 1683.78,
  height: 1190.55,
} as const;

export interface A2PdfDocumentSpec {
  title: string;
  subtitle?: string;
  metaLines?: string[];
  headers: string[];
  rows: string[][];
  totalsRows?: string[][];
  orientation?: PdfOrientation;
}

function toAsciiPdfText(raw: string): string {
  return raw
    .replace(/₹/g, 'Rs. ')
    .replace(/×/g, 'x')
    .replace(/—|–/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateCell(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 3))}...`;
}

/**
 * Builds a valid multi-page PDF 1.4 binary with exact A2 page dimensions
 * (`420 × 594 mm` portrait or `594 × 420 mm` landscape) on every page.
 */
export function buildA2PdfBytes(spec: A2PdfDocumentSpec): Uint8Array {
  const orientation: PdfOrientation = spec.orientation ?? 'portrait';
  const pageSize = orientation === 'landscape' ? A2_LANDSCAPE_PT : A2_PORTRAIT_PT;
  const pageW = pageSize.width;
  const pageH = pageSize.height;

  const marginX = 40;
  const marginTop = 44;
  const marginBottom = 44;
  const usableW = pageW - marginX * 2;
  const colCount = Math.max(1, spec.headers.length);
  const colWidth = usableW / colCount;
  const maxCellChars = Math.max(12, Math.floor(colWidth / 6.2));

  const rowHeight = 20;
  const headerBlockHeight = 76 + (spec.metaLines?.length ?? 0) * 16;
  const tableHeaderHeight = 24;
  const firstPageBodyTop = pageH - marginTop - headerBlockHeight - tableHeaderHeight;
  const contPageBodyTop = pageH - marginTop - 42 - tableHeaderHeight;

  const allRows: { cells: string[]; isTotal: boolean }[] = [
    ...spec.rows.map((cells) => ({ cells, isTotal: false })),
    ...(spec.totalsRows ?? []).map((cells) => ({ cells, isTotal: true })),
  ];

  // Paginate rows cleanly
  const pagesRows: { cells: string[]; isTotal: boolean }[][] = [];
  let idx = 0;
  let pageIndex = 0;
  while (idx < allRows.length || pagesRows.length === 0) {
    const startY = pageIndex === 0 ? firstPageBodyTop : contPageBodyTop;
    const capacity = Math.max(1, Math.floor((startY - marginBottom - 20) / rowHeight));
    const slice = allRows.slice(idx, idx + capacity);
    pagesRows.push(slice);
    idx += slice.length;
    pageIndex += 1;
    if (allRows.length === 0) break;
  }

  const totalPages = pagesRows.length;
  const contentStreams: string[] = pagesRows.map((pageRows, pIdx) => {
    const ops: string[] = [];
    let y = pageH - marginTop;

    // Header
    ops.push('BT');
    ops.push(`/F2 18 Tf`);
    ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${y.toFixed(2)} Tm`);
    ops.push(`(${toAsciiPdfText(spec.title)}) Tj`);
    ops.push('ET');
    y -= 22;

    if (pIdx === 0 && spec.subtitle) {
      ops.push('BT');
      ops.push(`/F1 12 Tf`);
      ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${y.toFixed(2)} Tm`);
      ops.push(`(${toAsciiPdfText(spec.subtitle)}) Tj`);
      ops.push('ET');
      y -= 16;
    }
    if (pIdx === 0 && spec.metaLines) {
      for (const meta of spec.metaLines) {
        ops.push('BT');
        ops.push(`/F1 10 Tf`);
        ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${y.toFixed(2)} Tm`);
        ops.push(`(${toAsciiPdfText(meta)}) Tj`);
        ops.push('ET');
        y -= 15;
      }
    }

    y -= 10;

    // Table header bar
    ops.push('0.251 0.290 0.200 rg');
    ops.push(`${marginX.toFixed(2)} ${(y - 18).toFixed(2)} ${usableW.toFixed(2)} 20 re f`);
    ops.push('1 1 1 rg');
    spec.headers.forEach((h, cIdx) => {
      const x = marginX + cIdx * colWidth + 6;
      ops.push('BT');
      ops.push(`/F2 11 Tf`);
      ops.push(`1 0 0 1 ${x.toFixed(2)} ${(y - 12).toFixed(2)} Tm`);
      ops.push(`(${toAsciiPdfText(truncateCell(h, maxCellChars))}) Tj`);
      ops.push('ET');
    });
    y -= 24;

    // Rows
    for (const row of pageRows) {
      if (row.isTotal) {
        ops.push('0.988 0.914 0.839 rg');
        ops.push(`${marginX.toFixed(2)} ${(y - 15).toFixed(2)} ${usableW.toFixed(2)} 19 re f`);
      }
      ops.push('0.161 0.161 0.161 rg');
      for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
        const cellText = row.cells[cIdx] ?? '';
        const x = marginX + cIdx * colWidth + 6;
        ops.push('BT');
        ops.push(`${row.isTotal ? '/F2' : '/F1'} 10 Tf`);
        ops.push(`1 0 0 1 ${x.toFixed(2)} ${(y - 10).toFixed(2)} Tm`);
        ops.push(`(${toAsciiPdfText(truncateCell(cellText, maxCellChars))}) Tj`);
        ops.push('ET');
      }
      ops.push('0.835 0.839 0.816 RG 0.5 w');
      ops.push(`${marginX.toFixed(2)} ${(y - 15).toFixed(2)} m ${(marginX + usableW).toFixed(2)} ${(y - 15).toFixed(2)} l S`);
      y -= rowHeight;
    }

    // Footer page number
    ops.push('0.45 0.45 0.45 rg');
    ops.push('BT');
    ops.push(`/F1 9 Tf`);
    ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${(marginBottom - 18).toFixed(2)} Tm`);
    ops.push(`(Page ${pIdx + 1} of ${totalPages} - A2 ${orientation}) Tj`);
    ops.push('ET');

    return ops.join('\n');
  });

  // Assemble PDF objects:
  // 1: Catalog, 2: Pages, 3: Font F1, 4: Font F2, then pairs of (Page, Content)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  objects.push('<< /Type /Catalog /Pages 2 0 R >>'); // 1
  objects.push('__PAGES_PLACEHOLDER__'); // 2
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 3
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'); // 4

  const mediaBox = `[0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}]`;

  for (const stream of contentStreams) {
    const pageId = objects.length + 1;
    const contentId = objects.length + 2;
    pageObjIds.push(pageId);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox ${mediaBox} /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    objects.push(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;

  // Serialize with exact byte offsets
  const chunks: string[] = ['%PDF-1.4\n'];
  let offset = chunks[0].length;
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(offset);
    const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(entry);
    offset += entry.length;
  }

  const xrefOffset = offset;
  const xrefLines = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((off) => `${String(off).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  ];
  chunks.push(xrefLines.join(''));

  const fullStr = chunks.join('');
  const bytes = new Uint8Array(fullStr.length);
  for (let i = 0; i < fullStr.length; i += 1) {
    bytes[i] = fullStr.charCodeAt(i) & 0xff;
  }
  return bytes;
}
