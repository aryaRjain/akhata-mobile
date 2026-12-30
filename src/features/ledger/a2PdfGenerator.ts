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

/**
 * Exact A5 Portrait dimensions in PDF points (148 mm × 210 mm):
 * - Portrait: 148 mm × 210 mm -> 419.53 × 595.28 pt
 */
export const A5_PORTRAIT_MM = { width: 148, height: 210 } as const;
export const A5_PORTRAIT_PT = {
  width: 419.53,
  height: 595.28,
} as const;

export type PdfPageSize = 'a2' | 'a5';

export type PdfColumnAlign = 'left' | 'center' | 'right';

export interface A2VoucherHeaderMeta {
  businessName: string;
  documentTitle: string;
  customerLabel?: string;
  customerName: string;
  customerSubtext?: string;
  docNoLabel?: string;
  docNo: string;
  dateLabel?: string;
  date: string;
  note?: string;
  totalNos?: string;
  totalLabel?: string;
  totalValue: string;
  amountInWords?: string;
}

export interface A2StatementRow {
  date: string;
  document: string;
  description: string;
  debit: string;
  credit: string;
}

export interface A2StatementMeta {
  partyName: string;
  subtitle: string;
  rows: A2StatementRow[];
  totalDebit: string;
  totalCredit: string;
  closingDebit: string;
  closingCredit: string;
}

export interface A2PdfDocumentSpec {
  title: string;
  subtitle?: string;
  metaLines?: string[];
  headers: string[];
  rows: string[][];
  totalsRows?: string[][];
  orientation?: PdfOrientation;
  /** Optional relative column widths (auto-normalized to usable width). */
  columnWidths?: number[];
  /** Optional per-column horizontal alignments. */
  columnAligns?: PdfColumnAlign[];
  /** Optional Estimate/Voucher header & footer layout (strictly A2 Portrait). */
  voucherMeta?: A2VoucherHeaderMeta;
  /** Optional 5-column Account Statement layout (strictly A2 Portrait). */
  statementMeta?: A2StatementMeta;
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

/** Rough Helvetica width estimate (in points) for right/center alignment. */
function estimateTextWidth(text: string, fontSize: number, bold: boolean): number {
  const factor = bold ? 0.54 : 0.50;
  return text.length * fontSize * factor;
}

function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    trimmed[maxLines - 1] = truncateCell(trimmed[maxLines - 1] ?? '', maxChars);
    return trimmed;
  }
  const lastIdx = lines.length - 1;
  if ((lines[lastIdx] ?? '').length > maxChars) {
    lines[lastIdx] = truncateCell(lines[lastIdx] ?? '', maxChars);
  }
  return lines;
}

function buildVoucherEstimatePdfStreams(
  spec: A2PdfDocumentSpec,
  meta: A2VoucherHeaderMeta,
): { streams: string[]; pageW: number; pageH: number; orientation: PdfOrientation } {
  // Sales/Purchase vouchers are strictly A2 Portrait ONLY (420mm x 594mm).
  const orientation: PdfOrientation = 'portrait';
  const pageW = A2_PORTRAIT_PT.width;
  const pageH = A2_PORTRAIT_PT.height;

  // Outer page margin around the invoice box: 32pt on all sides (within 28pt-36pt spec).
  const marginX = 32;
  const marginTop = 32;
  const marginBottom = 32;
  const boxW = pageW - marginX * 2;
  const boxRight = marginX + boxW;

  // Title above top box border: centered uppercase ESTIMATE (32pt Bold)
  const titleFontSize = 32;
  const titleBaselineY = pageH - marginTop - 26;
  const boxTop = pageH - marginTop - 46;
  const boxBottom = marginBottom;

  // Column proportions: SN (6%), PARTICULARS (44%), PKT (10%), NOS (10%), RATE (13%), AMOUNT (17%)
  const colCount = Math.max(1, spec.headers.length);
  const weights =
    spec.columnWidths && spec.columnWidths.length === colCount
      ? spec.columnWidths
      : [0.06, 0.44, 0.10, 0.10, 0.13, 0.17];
  const weightSum = weights.reduce((acc, w) => acc + Math.max(0.01, w), 0);
  const colWidths = weights.map((w) => (Math.max(0.01, w) / weightSum) * boxW);
  const colStarts: number[] = [];
  let cursorX = marginX;
  for (const w of colWidths) {
    colStarts.push(cursorX);
    cursorX += w;
  }

  const aligns: PdfColumnAlign[] =
    spec.columnAligns && spec.columnAligns.length === colCount
      ? spec.columnAligns
      : ['center', 'left', 'center', 'center', 'right', 'right'];

  // Header & table structural heights (in points)
  const headerBoxH = 98;
  const headerSpacerH = 20;
  const colHeaderH = 48;
  const rowH = 48; // >= 44pt body row height

  // Footer heights (final page only)
  const summaryRowH = 48;
  const footerSpacerH = 104;
  const wordsRowH = 58;
  const footerH = summaryRowH + footerSpacerH + wordsRowH;

  const bodyTop = boxTop - headerBoxH - headerSpacerH - colHeaderH;
  const finalBodyLimit = boxBottom + footerH;
  const nonFinalBodyLimit = boxBottom;

  const finalCapacity = Math.max(1, Math.floor((bodyTop - finalBodyLimit) / rowH));
  const nonFinalCapacity = Math.max(1, Math.floor((bodyTop - nonFinalBodyLimit) / rowH));

  // Paginate rows cleanly so footer always sits at bottom of final page alongside >= 1 row if rows exist.
  const pagesRows: string[][][] = [];
  if (spec.rows.length === 0) {
    pagesRows.push([]);
  } else {
    let idx = 0;
    while (idx < spec.rows.length) {
      const remaining = spec.rows.length - idx;
      if (remaining <= finalCapacity) {
        pagesRows.push(spec.rows.slice(idx));
        break;
      }
      if (remaining <= nonFinalCapacity) {
        // Reserve at least 1 row for the final page that carries the footer block.
        const take = Math.max(1, remaining - 1);
        pagesRows.push(spec.rows.slice(idx, idx + take));
        idx += take;
      } else {
        pagesRows.push(spec.rows.slice(idx, idx + nonFinalCapacity));
        idx += nonFinalCapacity;
      }
    }
  }

  const padX = 12;
  const headerSplitX = marginX + boxW * 0.72;
  const footerRemarkRightX = colStarts[3] ?? marginX + boxW * 0.60;
  const footerNosLeftX = footerRemarkRightX;
  const footerNosRightX = colStarts[4] ?? marginX + boxW * 0.70;
  const footerTotalLabelLeftX = footerNosRightX;
  const footerTotalLabelRightX = colStarts[5] ?? marginX + boxW * 0.83;
  const amountColLeftX = footerTotalLabelRightX;
  const amountColW = boxRight - amountColLeftX;

  const drawText = (
    ops: string[],
    text: string,
    x: number,
    baselineY: number,
    font: '/F1' | '/F2',
    fontSize: number,
  ) => {
    ops.push('BT');
    ops.push(`${font} ${fontSize} Tf`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${baselineY.toFixed(2)} Tm`);
    ops.push(`(${toAsciiPdfText(text)}) Tj`);
    ops.push('ET');
  };

  const drawCellText = (
    ops: string[],
    text: string,
    colIdx: number,
    baselineY: number,
    font: '/F1' | '/F2',
    fontSize: number,
    alignOverride?: PdfColumnAlign,
  ) => {
    const colStart = colStarts[colIdx] ?? marginX;
    const colW = colWidths[colIdx] ?? boxW;
    const maxChars = Math.max(3, Math.floor((colW - padX * 2) / (fontSize * 0.50)));
    const safe = truncateCell(text, maxChars);
    const estW = estimateTextWidth(toAsciiPdfText(safe), fontSize, font === '/F2');
    const align = alignOverride ?? aligns[colIdx] ?? 'left';

    let x = colStart + padX;
    if (align === 'right') {
      x = colStart + colW - padX - estW;
    } else if (align === 'center') {
      x = colStart + (colW - estW) / 2;
    }
    drawText(ops, safe, x, baselineY, font, fontSize);
  };

  const streams = pagesRows.map((pageRows, pIdx) => {
    const ops: string[] = [];
    const isFinalPage = pIdx === pagesRows.length - 1;

    // 1. Centered uppercase ESTIMATE title above outer box (32pt Bold)
    const titleText = (meta.documentTitle || 'ESTIMATE').toUpperCase();
    const titleW = estimateTextWidth(toAsciiPdfText(titleText), titleFontSize, true);
    ops.push('0 0 0 rg');
    drawText(ops, titleText, (pageW - titleW) / 2, titleBaselineY, '/F2', titleFontSize);

    // 2. Outer box frame (2pt #1A1A1A)
    ops.push('0.102 0.102 0.102 RG 2 w');
    ops.push(`${marginX.toFixed(2)} ${boxBottom.toFixed(2)} ${boxW.toFixed(2)} ${(boxTop - boxBottom).toFixed(2)} re S`);

    // 3. Header Box (Left 72% uppercase Party Name, Right 28% Voucher No + DD-MM-YYYY Date)
    const headerBoxBottom = boxTop - headerBoxH;
    ops.push('0.102 0.102 0.102 RG 1.5 w');
    ops.push(`${marginX.toFixed(2)} ${headerBoxBottom.toFixed(2)} m ${boxRight.toFixed(2)} ${headerBoxBottom.toFixed(2)} l S`);
    ops.push(`${headerSplitX.toFixed(2)} ${boxTop.toFixed(2)} m ${headerSplitX.toFixed(2)} ${headerBoxBottom.toFixed(2)} l S`);

    // Left cell: Party Name (25pt Bold uppercase, top-left aligned)
    const partyName = (meta.customerName || 'NOT SELECTED').toUpperCase();
    const partyLeftMaxChars = Math.max(12, Math.floor((headerSplitX - marginX - 36) / (25 * 0.54)));
    const partyLines = wrapTextLines(partyName, partyLeftMaxChars, 2);
    ops.push('0 0 0 rg');
    partyLines.forEach((line, i) => {
      drawText(ops, line, marginX + 18, boxTop - 40 - i * 30, '/F2', 25);
    });

    // Right cell: Doc No on line 1, Date (DD-MM-YYYY) on line 2 (23pt centered)
    const rightCellW = boxRight - headerSplitX;
    const docNoText = meta.docNo || 'Draft';
    const docNoW = estimateTextWidth(toAsciiPdfText(docNoText), 23, false);
    const dateText = meta.date || '';
    const dateW = estimateTextWidth(toAsciiPdfText(dateText), 23, false);
    ops.push('0.102 0.102 0.102 rg');
    drawText(ops, docNoText, headerSplitX + (rightCellW - docNoW) / 2, boxTop - 40, '/F1', 23);
    drawText(ops, dateText, headerSplitX + (rightCellW - dateW) / 2, boxTop - 74, '/F1', 23);

    // 4. Thin blank spacer strip (20pt tall) with bottom horizontal rule
    const spacerBottom = headerBoxBottom - headerSpacerH;
    ops.push('0.102 0.102 0.102 RG 1.5 w');
    ops.push(`${marginX.toFixed(2)} ${spacerBottom.toFixed(2)} m ${boxRight.toFixed(2)} ${spacerBottom.toFixed(2)} l S`);

    // 5. 6-Column Header Row (21pt Bold uppercase, centered)
    const colHeaderTop = spacerBottom;
    const colHeaderBottom = colHeaderTop - colHeaderH;
    ops.push('0.102 0.102 0.102 RG 1.5 w');
    ops.push(`${marginX.toFixed(2)} ${colHeaderBottom.toFixed(2)} m ${boxRight.toFixed(2)} ${colHeaderBottom.toFixed(2)} l S`);

    ops.push('0 0 0 rg');
    for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
      drawCellText(ops, (spec.headers[cIdx] ?? '').toUpperCase(), cIdx, colHeaderBottom + 16, '/F2', 21, 'center');
    }

    // 6. Full-height vertical column grid lines down to footer block (or outer bottom)
    const verticalLinesBottom = isFinalPage ? boxBottom + footerH : boxBottom;
    ops.push('0.102 0.102 0.102 RG 1.5 w');
    for (let cIdx = 1; cIdx < colCount; cIdx += 1) {
      const lx = colStarts[cIdx] ?? marginX;
      ops.push(`${lx.toFixed(2)} ${colHeaderTop.toFixed(2)} m ${lx.toFixed(2)} ${verticalLinesBottom.toFixed(2)} l S`);
    }

    // 7. Table Body Rows (23pt Regular, 48pt row height)
    let y = colHeaderBottom;
    ops.push('0.102 0.102 0.102 rg');
    for (const cells of pageRows) {
      const rowBottom = y - rowH;
      for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
        drawCellText(ops, cells[cIdx] ?? '', cIdx, rowBottom + 16, '/F1', 23);
      }
      y = rowBottom;
    }

    // 8. Footer Block (anchored at bottom of outer box on final page only)
    if (isFinalPage) {
      const footerTop = boxBottom + footerH;
      const summaryBottom = footerTop - summaryRowH;
      const spacerRowBottom = summaryBottom - footerSpacerH;

      // Top horizontal rule of footer block
      ops.push('0.102 0.102 0.102 RG 1.5 w');
      ops.push(`${marginX.toFixed(2)} ${footerTop.toFixed(2)} m ${boxRight.toFixed(2)} ${footerTop.toFixed(2)} l S`);

      // Row 1 (Summary Row) internal vertical dividers: PKT/NOS, NOS/RATE, RATE/AMOUNT
      ops.push(`${footerNosLeftX.toFixed(2)} ${footerTop.toFixed(2)} m ${footerNosLeftX.toFixed(2)} ${summaryBottom.toFixed(2)} l S`);
      ops.push(`${footerTotalLabelLeftX.toFixed(2)} ${footerTop.toFixed(2)} m ${footerTotalLabelLeftX.toFixed(2)} ${summaryBottom.toFixed(2)} l S`);

      // Row 1 bottom horizontal rule
      ops.push(`${marginX.toFixed(2)} ${summaryBottom.toFixed(2)} m ${boxRight.toFixed(2)} ${summaryBottom.toFixed(2)} l S`);

      // Row 1 text: Remark (21pt Regular), Total NOS (21pt Bold centered), TOTAL (21pt Bold centered), Subtotal (21pt Bold right)
      const noteValue = (meta.note ?? '').trim();
      const remarkText = noteValue ? `Remark: ${noteValue}` : 'Remark:';
      const remarkMaxChars = Math.max(20, Math.floor((footerRemarkRightX - marginX - 24) / (21 * 0.50)));
      ops.push('0.102 0.102 0.102 rg');
      drawText(ops, truncateCell(remarkText, remarkMaxChars), marginX + 14, summaryBottom + 16, '/F1', 21);

      ops.push('0 0 0 rg');
      const totalNosText = meta.totalNos ?? '';
      const totalNosW = estimateTextWidth(toAsciiPdfText(totalNosText), 21, true);
      const nosCellW = footerNosRightX - footerNosLeftX;
      drawText(ops, totalNosText, footerNosLeftX + (nosCellW - totalNosW) / 2, summaryBottom + 16, '/F2', 21);

      const totalLabelText = (meta.totalLabel || 'TOTAL').toUpperCase();
      const totalLabelW = estimateTextWidth(toAsciiPdfText(totalLabelText), 21, true);
      const rateCellW = footerTotalLabelRightX - footerTotalLabelLeftX;
      drawText(ops, totalLabelText, footerTotalLabelLeftX + (rateCellW - totalLabelW) / 2, summaryBottom + 16, '/F2', 21);

      const totalValText = meta.totalValue || '0.00';
      const totalValW = estimateTextWidth(toAsciiPdfText(totalValText), 21, true);
      drawText(ops, totalValText, boxRight - padX - totalValW, summaryBottom + 16, '/F2', 21);

      // Row 2 bottom horizontal rule (above Words & Grand Total row)
      ops.push('0.102 0.102 0.102 RG 1.5 w');
      ops.push(`${marginX.toFixed(2)} ${spacerRowBottom.toFixed(2)} m ${boxRight.toFixed(2)} ${spacerRowBottom.toFixed(2)} l S`);

      // AMOUNT column vertical divider extended down through Row 1, Row 2, and Row 3
      ops.push(`${amountColLeftX.toFixed(2)} ${footerTop.toFixed(2)} m ${amountColLeftX.toFixed(2)} ${boxBottom.toFixed(2)} l S`);

      // Row 3 (Words & Grand Total Box):
      // Left: Rs: <Indian Amount In Words> Only. (19pt Regular)
      const wordsText = meta.amountInWords || 'Rs: Zero Only.';
      const wordsMaxChars = Math.max(30, Math.floor((amountColLeftX - marginX - 30) / (19 * 0.49)));
      const wordsLines = wrapTextLines(wordsText, wordsMaxChars, 2);
      ops.push('0.102 0.102 0.102 rg');
      if (wordsLines.length === 1) {
        drawText(ops, wordsLines[0] ?? '', marginX + 16, boxBottom + 22, '/F1', 19);
      } else {
        wordsLines.forEach((line, i) => {
          drawText(ops, line, marginX + 16, boxBottom + 33 - i * 21, '/F1', 19);
        });
      }

      // Right: Rs. left-aligned + Grand Total right-aligned (25pt Bold)
      ops.push('0 0 0 rg');
      drawText(ops, 'Rs.', amountColLeftX + 12, boxBottom + 20, '/F2', 25);
      const grandTotalW = estimateTextWidth(toAsciiPdfText(totalValText), 25, true);
      const grandX = Math.max(
        amountColLeftX + 54,
        amountColLeftX + amountColW - padX - grandTotalW,
      );
      drawText(ops, totalValText, grandX, boxBottom + 20, '/F2', 25);
    }

    return ops.join('\n');
  });

  return { streams, pageW, pageH, orientation };
}

function buildStatementPdfStreams(
  meta: A2StatementMeta,
): { streams: string[]; pageW: number; pageH: number; orientation: PdfOrientation } {
  // Account Statement is strictly vertical A5 Portrait (148mm x 210mm -> 419.53 x 595.28 pt).
  const orientation: PdfOrientation = 'portrait';
  const pageW = A5_PORTRAIT_PT.width;
  const pageH = A5_PORTRAIT_PT.height;

  // Compact balanced margins for crisp readability on mobile & WhatsApp previews
  const marginX = 20;
  const marginTop = 20;
  const marginBottom = 24;
  const tableW = pageW - marginX * 2;

  // 5-column proportions: Date 16%, Document 21%, Description 29%, Debit 17%, Credit 17%
  const colFractions = [0.16, 0.21, 0.29, 0.17, 0.17];
  const colWidths = colFractions.map((f) => f * tableW);
  const colStarts: number[] = [];
  let cursorX = marginX;
  for (const w of colWidths) {
    colStarts.push(cursorX);
    cursorX += w;
  }

  const headers = ['Date', 'Document', 'Description', 'Debit', 'Credit'];
  const headerAligns: PdfColumnAlign[] = ['right', 'right', 'left', 'right', 'right'];
  const padX = 4.5;

  // Increased visible font sizes scaled for comfortable A5 Portrait phone readability
  const titleFontSize = 13;
  const subtitleFontSize = 12;
  const headerFontSize = 10.5;
  const bodyFontSize = 9.5;
  const summaryLabelFontSize = 10.5;
  const summaryAmountFontSize = 9.5;

  const titleBlockH = 40; // Party Name + Subtitle + spacing
  const headerRowH = 24;
  const summaryRowH = 24;
  const totalSummaryH = summaryRowH * 2;

  const bodyTop = pageH - marginTop - titleBlockH - headerRowH;
  const finalBodyLimit = marginBottom + totalSummaryH;
  const nonFinalBodyLimit = marginBottom;

  const maxDocChars = Math.max(9, Math.floor(((colWidths[1] ?? 70) - padX * 2) / (bodyFontSize * 0.50)));
  const maxDescChars = Math.max(12, Math.floor(((colWidths[2] ?? 108) - padX * 2) / (bodyFontSize * 0.54)));

  const measuredRows = meta.rows.map((row) => {
    const docLines = wrapTextLines(row.document, maxDocChars, 2);
    const descLines = wrapTextLines(row.description, maxDescChars, 2);
    const lineCount = Math.max(1, docLines.length, descLines.length);
    const height = lineCount > 1 ? 32 : 22;
    return { row, docLines, descLines, height };
  });

  // Paginate cleanly using actual wrapped row heights
  type MeasuredRow = (typeof measuredRows)[number];
  const pagesRows: MeasuredRow[][] = [];
  if (measuredRows.length === 0) {
    pagesRows.push([]);
  } else {
    let idx = 0;
    while (idx < measuredRows.length) {
      const remaining = measuredRows.slice(idx);
      const remainingH = remaining.reduce((sum, r) => sum + r.height, 0);
      if (remainingH <= bodyTop - finalBodyLimit) {
        pagesRows.push(remaining);
        break;
      }

      const pageSlice: MeasuredRow[] = [];
      let usedH = 0;
      const availableNonFinal = bodyTop - nonFinalBodyLimit;
      for (const r of remaining) {
        if (pageSlice.length > 0 && usedH + r.height > availableNonFinal) {
          break;
        }
        pageSlice.push(r);
        usedH += r.height;
      }

      // Reserve at least 1 row for the final page so summary rows are accompanied by a row
      if (idx + pageSlice.length === measuredRows.length && pageSlice.length > 1) {
        pageSlice.pop();
      }

      pagesRows.push(pageSlice);
      idx += pageSlice.length;
    }
  }

  const drawText = (
    ops: string[],
    text: string,
    x: number,
    baselineY: number,
    font: '/F1' | '/F2',
    fontSize: number,
  ) => {
    ops.push('BT');
    ops.push(`${font} ${fontSize} Tf`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${baselineY.toFixed(2)} Tm`);
    ops.push(`(${toAsciiPdfText(text)}) Tj`);
    ops.push('ET');
  };

  const drawAlignedInRect = (
    ops: string[],
    text: string,
    leftX: number,
    width: number,
    baselineY: number,
    font: '/F1' | '/F2',
    fontSize: number,
    align: PdfColumnAlign,
  ) => {
    if (!text) return;
    const estW = estimateTextWidth(toAsciiPdfText(text), fontSize, font === '/F2') * (font === '/F2' ? 1.06 : 1.03);
    let x = leftX + padX;
    if (align === 'right') {
      x = leftX + width - padX - estW;
    } else if (align === 'center') {
      x = leftX + (width - estW) / 2;
    }
    drawText(ops, text, x, baselineY, font, fontSize);
  };

  const streams = pagesRows.map((pageRows, pIdx) => {
    const ops: string[] = [];
    const isFinalPage = pIdx === pagesRows.length - 1;
    let y = pageH - marginTop;

    // 1. Centered Party Name (13pt Bold #000000) & Subtitle (12pt Bold #000000)
    ops.push('0 0 0 rg');
    const partyW = estimateTextWidth(toAsciiPdfText(meta.partyName), titleFontSize, true) * 1.06;
    drawText(ops, meta.partyName, (pageW - partyW) / 2, y - 10, '/F2', titleFontSize);
    y -= 17;

    const subW = estimateTextWidth(toAsciiPdfText(meta.subtitle), subtitleFontSize, true) * 1.06;
    drawText(ops, meta.subtitle, (pageW - subW) / 2, y - 9.5, '/F2', subtitleFontSize);
    y -= 23;

    // 2. Table Header Row (#C0C0C0 fill, 10.5pt Bold #000000, 0.5pt #000000 borders)
    const headerTop = y;
    const headerBottom = headerTop - headerRowH;

    ops.push('0.753 0.753 0.753 rg');
    ops.push(`${marginX.toFixed(2)} ${headerBottom.toFixed(2)} ${tableW.toFixed(2)} ${headerRowH.toFixed(2)} re f`);

    ops.push('0 0 0 RG 0.5 w');
    ops.push(`${marginX.toFixed(2)} ${headerBottom.toFixed(2)} ${tableW.toFixed(2)} ${headerRowH.toFixed(2)} re S`);
    for (let cIdx = 1; cIdx < 5; cIdx += 1) {
      const lx = colStarts[cIdx] ?? marginX;
      ops.push(`${lx.toFixed(2)} ${headerTop.toFixed(2)} m ${lx.toFixed(2)} ${headerBottom.toFixed(2)} l S`);
    }

    ops.push('0 0 0 rg');
    for (let cIdx = 0; cIdx < 5; cIdx += 1) {
      drawAlignedInRect(
        ops,
        headers[cIdx] ?? '',
        colStarts[cIdx] ?? marginX,
        colWidths[cIdx] ?? tableW,
        headerBottom + (headerRowH - headerFontSize * 0.72) / 2,
        '/F2',
        headerFontSize,
        headerAligns[cIdx] ?? 'left',
      );
    }
    y = headerBottom;

    // 3. Body Rows (0.5pt #000000 grid borders)
    for (const item of pageRows) {
      const rowTop = y;
      const rowBottom = rowTop - item.height;

      ops.push('0 0 0 RG 0.5 w');
      ops.push(`${marginX.toFixed(2)} ${rowBottom.toFixed(2)} ${tableW.toFixed(2)} ${item.height.toFixed(2)} re S`);
      for (let cIdx = 1; cIdx < 5; cIdx += 1) {
        const lx = colStarts[cIdx] ?? marginX;
        ops.push(`${lx.toFixed(2)} ${rowTop.toFixed(2)} m ${lx.toFixed(2)} ${rowBottom.toFixed(2)} l S`);
      }

      const singleLineBaseY = rowBottom + (item.height - bodyFontSize * 0.72) / 2;
      ops.push('0 0 0 rg');

      // Date (right-aligned, Regular)
      drawAlignedInRect(ops, item.row.date, colStarts[0] ?? marginX, colWidths[0] ?? 0, singleLineBaseY, '/F1', bodyFontSize, 'right');

      // Document (left-aligned, Regular, wraps up to 2 lines)
      if (item.docLines.length <= 1) {
        drawAlignedInRect(ops, item.docLines[0] ?? '', colStarts[1] ?? marginX, colWidths[1] ?? 0, singleLineBaseY, '/F1', bodyFontSize, 'left');
      } else {
        item.docLines.forEach((line, li) => {
          drawAlignedInRect(ops, line, colStarts[1] ?? marginX, colWidths[1] ?? 0, rowTop - 12.5 - li * 11.5, '/F1', bodyFontSize, 'left');
        });
      }

      // Description (left-aligned, BOLD, wraps up to 2 lines)
      if (item.descLines.length <= 1) {
        drawAlignedInRect(ops, item.descLines[0] ?? '', colStarts[2] ?? marginX, colWidths[2] ?? 0, singleLineBaseY, '/F2', bodyFontSize, 'left');
      } else {
        item.descLines.forEach((line, li) => {
          drawAlignedInRect(ops, line, colStarts[2] ?? marginX, colWidths[2] ?? 0, rowTop - 12.5 - li * 11.5, '/F2', bodyFontSize, 'left');
        });
      }

      // Debit (right-aligned, Regular)
      drawAlignedInRect(ops, item.row.debit, colStarts[3] ?? marginX, colWidths[3] ?? 0, singleLineBaseY, '/F1', bodyFontSize, 'right');

      // Credit (right-aligned, Regular)
      drawAlignedInRect(ops, item.row.credit, colStarts[4] ?? marginX, colWidths[4] ?? 0, singleLineBaseY, '/F1', bodyFontSize, 'right');

      y = rowBottom;
    }

    // 4. Summary Rows (Total & Closing Balance) on final page only
    if (isFinalPage) {
      const descLeftX = colStarts[2] ?? marginX;
      const descW = colWidths[2] ?? 0;
      const debitLeftX = colStarts[3] ?? marginX;
      const debitW = colWidths[3] ?? 0;
      const creditLeftX = colStarts[4] ?? marginX;
      const creditW = colWidths[4] ?? 0;

      const drawSummaryRow = (label: string, debitVal: string, creditVal: string) => {
        const rowTop = y;
        const rowBottom = rowTop - summaryRowH;

        // #C0C0C0 fill on Description label cell only
        ops.push('0.753 0.753 0.753 rg');
        ops.push(`${descLeftX.toFixed(2)} ${rowBottom.toFixed(2)} ${descW.toFixed(2)} ${summaryRowH.toFixed(2)} re f`);

        // Outer box & vertical dividers (NO divider between Date and Document -> merged cell!)
        ops.push('0 0 0 RG 0.5 w');
        ops.push(`${marginX.toFixed(2)} ${rowBottom.toFixed(2)} ${tableW.toFixed(2)} ${summaryRowH.toFixed(2)} re S`);
        ops.push(`${descLeftX.toFixed(2)} ${rowTop.toFixed(2)} m ${descLeftX.toFixed(2)} ${rowBottom.toFixed(2)} l S`);
        ops.push(`${debitLeftX.toFixed(2)} ${rowTop.toFixed(2)} m ${debitLeftX.toFixed(2)} ${rowBottom.toFixed(2)} l S`);
        ops.push(`${creditLeftX.toFixed(2)} ${rowTop.toFixed(2)} m ${creditLeftX.toFixed(2)} ${rowBottom.toFixed(2)} l S`);

        ops.push('0 0 0 rg');
        drawAlignedInRect(
          ops,
          label,
          descLeftX,
          descW,
          rowBottom + (summaryRowH - summaryLabelFontSize * 0.72) / 2,
          '/F2',
          summaryLabelFontSize,
          'right',
        );
        drawAlignedInRect(
          ops,
          debitVal,
          debitLeftX,
          debitW,
          rowBottom + (summaryRowH - summaryAmountFontSize * 0.72) / 2,
          '/F2',
          summaryAmountFontSize,
          'right',
        );
        drawAlignedInRect(
          ops,
          creditVal,
          creditLeftX,
          creditW,
          rowBottom + (summaryRowH - summaryAmountFontSize * 0.72) / 2,
          '/F2',
          summaryAmountFontSize,
          'right',
        );

        y = rowBottom;
      };

      drawSummaryRow('Total', meta.totalDebit, meta.totalCredit);
      drawSummaryRow('Closing Balance', meta.closingDebit, meta.closingCredit);
    }

    return ops.join('\n');
  });

  return { streams, pageW, pageH, orientation };
}

/**
 * Builds a valid multi-page PDF 1.4 binary with exact A2 page dimensions
 * (`420 × 594 mm` portrait or `594 × 420 mm` landscape) on every page.
 */
export function buildA2PdfBytes(spec: A2PdfDocumentSpec): Uint8Array {
  let contentStreams: string[];
  let pageW: number;
  let pageH: number;

  if (spec.voucherMeta) {
    const built = buildVoucherEstimatePdfStreams(spec, spec.voucherMeta);
    contentStreams = built.streams;
    pageW = built.pageW;
    pageH = built.pageH;
  } else if (spec.statementMeta) {
    const built = buildStatementPdfStreams(spec.statementMeta);
    contentStreams = built.streams;
    pageW = built.pageW;
    pageH = built.pageH;
  } else {
    const orientation: PdfOrientation = spec.orientation ?? 'portrait';
    const pageSize = orientation === 'landscape' ? A2_LANDSCAPE_PT : A2_PORTRAIT_PT;
    pageW = pageSize.width;
    pageH = pageSize.height;

    const marginX = 56;
    const marginTop = 64;
    const marginBottom = 64;
    const usableW = pageW - marginX * 2;
    const colCount = Math.max(1, spec.headers.length);
    const colWidth = usableW / colCount;
    const maxCellChars = Math.max(10, Math.floor((colWidth - 20) / 11.5));

    const rowHeight = 50;
    const headerBlockHeight = 110 + (spec.metaLines?.length ?? 0) * 28;
    const tableHeaderHeight = 50;
    const firstPageBodyTop = pageH - marginTop - headerBlockHeight - tableHeaderHeight;
    const contPageBodyTop = pageH - marginTop - 68 - tableHeaderHeight;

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
    contentStreams = pagesRows.map((pageRows, pIdx) => {
      const ops: string[] = [];
      let y = pageH - marginTop;

      // Header (2x A4 scale for A2 mobile readability)
      ops.push('BT');
      ops.push(`/F2 32 Tf`);
      ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${(y - 14).toFixed(2)} Tm`);
      ops.push(`(${toAsciiPdfText(spec.title)}) Tj`);
      ops.push('ET');
      y -= 48;

      if (pIdx === 0 && spec.subtitle) {
        ops.push('BT');
        ops.push(`/F2 24 Tf`);
        ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${y.toFixed(2)} Tm`);
        ops.push(`(${toAsciiPdfText(spec.subtitle)}) Tj`);
        ops.push('ET');
        y -= 34;
      }
      if (pIdx === 0 && spec.metaLines) {
        for (const meta of spec.metaLines) {
          ops.push('BT');
          ops.push(`/F1 20 Tf`);
          ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${y.toFixed(2)} Tm`);
          ops.push(`(${toAsciiPdfText(meta)}) Tj`);
          ops.push('ET');
          y -= 28;
        }
      }

      y -= 18;

      // Table header bar (20pt Bold)
      ops.push('0.251 0.290 0.200 rg');
      ops.push(`${marginX.toFixed(2)} ${(y - 44).toFixed(2)} ${usableW.toFixed(2)} 46 re f`);
      ops.push('1 1 1 rg');
      spec.headers.forEach((h, cIdx) => {
        const x = marginX + cIdx * colWidth + 12;
        ops.push('BT');
        ops.push(`/F2 20 Tf`);
        ops.push(`1 0 0 1 ${x.toFixed(2)} ${(y - 28).toFixed(2)} Tm`);
        ops.push(`(${toAsciiPdfText(truncateCell(h, maxCellChars))}) Tj`);
        ops.push('ET');
      });
      y -= tableHeaderHeight;

      // Rows (24pt Regular / Bold totals, 50pt row height, 1.5pt dividers)
      for (const row of pageRows) {
        if (row.isTotal) {
          ops.push('0.988 0.914 0.839 rg');
          ops.push(`${marginX.toFixed(2)} ${(y - 48).toFixed(2)} ${usableW.toFixed(2)} 48 re f`);
        }
        ops.push('0.161 0.161 0.161 rg');
        for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
          const cellText = row.cells[cIdx] ?? '';
          const x = marginX + cIdx * colWidth + 12;
          ops.push('BT');
          ops.push(`${row.isTotal ? '/F2' : '/F1'} 24 Tf`);
          ops.push(`1 0 0 1 ${x.toFixed(2)} ${(y - 31).toFixed(2)} Tm`);
          ops.push(`(${toAsciiPdfText(truncateCell(cellText, maxCellChars))}) Tj`);
          ops.push('ET');
        }
        ops.push('0.80 0.82 0.79 RG 1.5 w');
        ops.push(`${marginX.toFixed(2)} ${(y - 48).toFixed(2)} m ${(marginX + usableW).toFixed(2)} ${(y - 48).toFixed(2)} l S`);
        y -= rowHeight;
      }

      // Footer page number
      ops.push('0.45 0.45 0.45 rg');
      ops.push('BT');
      ops.push(`/F1 18 Tf`);
      ops.push(`1 0 0 1 ${marginX.toFixed(2)} ${(marginBottom - 26).toFixed(2)} Tm`);
      ops.push(`(Page ${pIdx + 1} of ${totalPages} - A2 ${orientation}) Tj`);
      ops.push('ET');

      return ops.join('\n');
    });
  }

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
