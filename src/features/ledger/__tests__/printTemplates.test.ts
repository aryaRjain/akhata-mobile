import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildA2PdfBytes } from '../a2PdfGenerator';
import { computeAccountStatement } from '../ledgerMath';
import {
  buildBalancesPrintHtml,
  buildSalesPurchasePdfSpec,
  buildSalesPurchasePrintHtml,
  buildStatementPdfSpec,
  buildStatementPrintHtml,
  computeBalancesGroupSummary,
  formatIndianAmountInWords,
} from '../printTemplates';
import { computeBalancesReport, summarizeBalancesRows } from '../reportsMath';
import { cloneSampleData } from '../sampleData';

function extractMediaBoxes(pdfText: string): { w: number; h: number; raw: string }[] {
  const matches = pdfText.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g) ?? [];
  return matches.map((raw) => {
    const m = raw.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    return { w: Number(m?.[1] ?? 0), h: Number(m?.[2] ?? 0), raw };
  });
}

function extractFontSizes(pdfText: string): number[] {
  const sizes: number[] = [];
  const regex = /\/F[12] ([\d.]+) Tf/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pdfText)) !== null) {
    sizes.push(Number(match[1]));
  }
  return sizes;
}

describe('PDF, Print, and Balances Summary templates', () => {
  it('keeps Statement and Balances reports intact and renders vertical A2 Portrait ESTIMATE box-grid for Sales/Purchase', () => {
    const sample = cloneSampleData();
    const acc = sample.accounts[0];
    assert.ok(acc);
    const range = { from: '2026-04-01' as const, to: '2026-12-31' as const };
    const stmt = computeAccountStatement(acc, sample.vouchers, range, 'Pending');

    const stmtHtml = buildStatementPrintHtml(stmt);
    assert.ok(stmtHtml.includes(acc.name));
    assert.ok(stmtHtml.includes('A/c. Statement from 01/04/2026 to 31/12/2026'));
    assert.ok(stmtHtml.includes('@page { size: 148mm 210mm; margin: 0; }'));
    assert.ok(stmtHtml.includes('background: #C0C0C0'));
    assert.ok(stmtHtml.includes('Closing Balance'));

    const balRows = computeBalancesReport(sample.accounts, sample.vouchers, range, 'All');
    const balSummary = summarizeBalancesRows(balRows);
    const balHtml = buildBalancesPrintHtml({
      rows: balRows,
      summary: balSummary,
      range,
      groupChip: 'All',
      signFilter: 'All',
      query: '',
    });
    assert.ok(balHtml.includes('Akhata — Balances Report'));
    assert.ok(balHtml.includes(`Total (${balSummary.count})`));
    assert.ok(balHtml.includes('size: 594mm 420mm'));

    const groupSummary = computeBalancesGroupSummary(balRows);
    assert.ok(groupSummary.length > 0);
    const totalCount = groupSummary.reduce((s, g) => s + g.count, 0);
    assert.equal(totalCount, balRows.length);

    // Exact 7-row JIMI UDAIPUR fixture
    const estimateLines = [
      { name: 'A 72 250 CLS', pkt: 220, nos: 10, ratePaise: 1360, amountPaise: 2992000 },
      { name: 'A FLORA 250 ML NEW', pkt: 210, nos: 10, ratePaise: 1360, amountPaise: 2856000 },
      { name: 'A 72 250FLORA', pkt: 220, nos: 15, ratePaise: 1575, amountPaise: 5197500 },
      { name: 'A 100 ML IC', pkt: 210, nos: 5, ratePaise: 1260, amountPaise: 1323000 },
      { name: 'A 80 PLAIN IC', pkt: 200, nos: 10, ratePaise: 2150, amountPaise: 4300000 },
      { name: 'A 400 ML BRIO L', pkt: 110, nos: 3, ratePaise: 3450, amountPaise: 1138500 },
      { name: 'A 150 ML DONA', pkt: 100, nos: 35, ratePaise: 2900, amountPaise: 10150000 },
    ].map((item, idx) => {
      assert.equal(item.pkt * item.nos * item.ratePaise, item.amountPaise);
      return {
        id: `est-line-${idx + 1}`,
        productId: `prod-${idx + 1}`,
        productName: item.name,
        shortCode: `P${idx + 1}`,
        uom: 'Box',
        boxScaled: item.nos * 100,
        packDim1: item.pkt,
        packDim2: item.pkt,
        qtyScaled: 1000,
        unitsScaled: item.nos * item.pkt * 1000,
        ratePaise: item.ratePaise,
        amountPaise: item.amountPaise,
      };
    });

    const totalAmountPaise = estimateLines.reduce((s, l) => s + l.amountPaise, 0);
    assert.equal(totalAmountPaise, 27957000);
    assert.equal(
      formatIndianAmountInWords(totalAmountPaise),
      'Rs: Two Lakh Seventy Nine Thousand Five Hundred Seventy Only.',
    );
    assert.equal(
      formatIndianAmountInWords(15025),
      'Rs: One Hundred Fifty and 25 Paise Only.',
    );

    const invoiceInput = {
      kind: 'Sales' as const,
      docNumber: 3,
      date: '2026-05-01' as const,
      partyName: 'JIMI UDAIPUR',
      clientDocNo: '',
      clientDocDate: null,
      lines: estimateLines,
      narration: 'DIRECT IS GADI ME 1% DISCOUNT HE',
      totalUnitsScaled: estimateLines.reduce((s, l) => s + l.unitsScaled, 0),
      totalAmountPaise,
    };

    const invoiceHtml = buildSalesPurchasePrintHtml({
      ...invoiceInput,
      copies: 1,
      printer: 'Thermal',
    });

    assert.ok(invoiceHtml.includes('@page { size: 420mm 594mm; margin: 0; }'));
    assert.ok(!invoiceHtml.includes('size: 594mm 420mm'));
    assert.ok(invoiceHtml.includes('ESTIMATE'));
    assert.ok(invoiceHtml.includes('JIMI UDAIPUR'));
    assert.ok(invoiceHtml.includes('01-05-2026'));
    assert.ok(invoiceHtml.includes('Remark: DIRECT IS GADI ME 1% DISCOUNT HE'));
    assert.ok(invoiceHtml.includes('>88<'));
    assert.ok(invoiceHtml.includes('TOTAL'));
    assert.ok(invoiceHtml.includes('2,79,570.00'));
    assert.ok(invoiceHtml.includes('Rs: Two Lakh Seventy Nine Thousand Five Hundred Seventy Only.'));
    assert.ok(invoiceHtml.includes('₹'));
    assert.ok(!invoiceHtml.includes('Akhata - SALES/'));
    assert.ok(!invoiceHtml.includes('Copy 1/1'));
    assert.ok(!invoiceHtml.includes('Printer: Thermal'));

    // Verify 6-column table headers in exact order
    const headerOrder = ['SN', 'PARTICULARS', 'PKT', 'NOS', 'RATE', 'AMOUNT'];
    let lastPos = -1;
    for (const label of headerOrder) {
      const idx = invoiceHtml.indexOf(`>${label}</th>`);
      assert.ok(idx > lastPos, `Expected header <th>${label}</th> in order`);
      lastPos = idx;
    }

    // Verify PDF binary for Sales/Purchase voucher declares exact A2 Portrait MediaBox
    const voucherSpec = buildSalesPurchasePdfSpec(invoiceInput);
    assert.deepEqual(voucherSpec.headers, ['SN', 'PARTICULARS', 'PKT', 'NOS', 'RATE', 'AMOUNT']);
    assert.equal(voucherSpec.orientation, 'portrait');
    assert.equal(voucherSpec.voucherMeta?.totalNos, '88');
    assert.equal(voucherSpec.voucherMeta?.totalValue, '2,79,570.00');
    assert.equal(
      voucherSpec.voucherMeta?.amountInWords,
      'Rs: Two Lakh Seventy Nine Thousand Five Hundred Seventy Only.',
    );

    const voucherBytes = buildA2PdfBytes(voucherSpec);
    const voucherText = Array.from(voucherBytes, (b) => String.fromCharCode(b)).join('');
    assert.ok(voucherText.startsWith('%PDF-1.4\n'));
    assert.ok(voucherText.trimEnd().endsWith('%%EOF'));

    const boxes = extractMediaBoxes(voucherText);
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0]?.raw, '/MediaBox [0 0 1190.55 1683.78]');
    assert.ok((boxes[0]?.w ?? 0) < (boxes[0]?.h ?? 0), 'Expected portrait pageWidth < pageHeight');

    const fontSizes = extractFontSizes(voucherText);
    assert.ok(fontSizes.length > 0);
    for (const sz of fontSizes) {
      assert.ok(sz >= 18 && sz <= 32, `Expected font size in [18, 32], got ${sz}pt`);
    }

    assert.ok(voucherText.includes('(ESTIMATE) Tj'));
    assert.ok(voucherText.includes('(JIMI UDAIPUR) Tj'));
    assert.ok(voucherText.includes('(01-05-2026) Tj'));
    assert.ok(voucherText.includes('(88) Tj'));
    assert.ok(voucherText.includes('(TOTAL) Tj'));
    assert.ok(voucherText.includes('(2,79,570.00) Tj'));
    assert.ok(voucherText.includes('(Remark: DIRECT IS GADI ME 1% DISCOUNT HE) Tj'));
    assert.ok(
      voucherText.includes('(Rs: Two Lakh Seventy Nine Thousand Five Hundred Seventy Only.) Tj'),
    );
    assert.ok(!voucherText.includes('Copy 1/1'));
    assert.ok(!voucherText.includes('Printer: Thermal'));
  });

  it('paginates multi-page ESTIMATE PDFs in A2 Portrait with footer on final page only', () => {
    const manyLines = Array.from({ length: 30 }, (_, idx) => ({
      id: `line-${idx + 1}`,
      productId: `p-${idx + 1}`,
      productName: `ITEM ${idx + 1}`,
      shortCode: `I${idx + 1}`,
      uom: 'Box',
      boxScaled: 200,
      packDim1: 100,
      packDim2: 100,
      qtyScaled: 1000,
      unitsScaled: 200000,
      ratePaise: 1000,
      amountPaise: 200000,
    }));

    const spec = buildSalesPurchasePdfSpec({
      kind: 'Purchase',
      docNumber: 42,
      date: '2026-06-15',
      partyName: 'MULTI PAGE PARTY',
      clientDocNo: 'SUP-42',
      clientDocDate: '2026-06-15',
      lines: manyLines,
      narration: 'FINAL PAGE REMARK',
      totalUnitsScaled: manyLines.reduce((s, l) => s + l.unitsScaled, 0),
      totalAmountPaise: manyLines.reduce((s, l) => s + l.amountPaise, 0),
    });

    const bytes = buildA2PdfBytes(spec);
    const pdfText = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    const boxes = extractMediaBoxes(pdfText);
    assert.ok(boxes.length >= 2, `Expected >=2 pages for 30 rows, got ${boxes.length}`);
    for (const box of boxes) {
      assert.equal(box.raw, '/MediaBox [0 0 1190.55 1683.78]');
      assert.ok(box.w < box.h);
    }

    // Footer appears exactly once (on final page)
    const remarkMatches = pdfText.match(/\(Remark: FINAL PAGE REMARK\) Tj/g) ?? [];
    assert.equal(remarkMatches.length, 1);
    const estimateTitleMatches = pdfText.match(/\(ESTIMATE\) Tj/g) ?? [];
    assert.equal(estimateTitleMatches.length, boxes.length);
  });

  it('renders 5-column A5 Portrait Statement PDF for Settled, Net Debit, and Net Credit cases', () => {
    const sample = cloneSampleData();
    const baseAcc = sample.accounts[0];
    assert.ok(baseAcc);
    const account = { ...baseAcc, name: 'ANIL JI Choudhary,  Surat', openingBalancePaise: 0 };
    const range = { from: '2026-04-01' as const, to: '2026-12-21' as const };

    // 1. Settled case (Dr 6,000.00 / Cr 6,000.00 -> Closing Balance BOTH cells blank)
    const settledSpec = buildStatementPdfSpec({
      account,
      tab: 'Pending',
      range,
      openingBalancePaise: 0,
      periodDrPaise: 600000,
      periodCrPaise: 600000,
      closingBalancePaise: 0,
      pendingCount: 2,
      verifiedCount: 0,
      rows: [
        {
          id: 'r1',
          accountId: account.id,
          date: '2026-04-10',
          voucherLabel: 'SALES / 10031',
          counterpartyName: 'Sales A/c.',
          side: 'Dr',
          amountPaise: 600000,
          status: 'Pending',
        },
        {
          id: 'r2',
          accountId: account.id,
          date: '2026-04-15',
          voucherLabel: 'RECEIPT / 4',
          counterpartyName: 'Online',
          side: 'Cr',
          amountPaise: -600000,
          status: 'Pending',
        },
      ],
    });
    assert.deepEqual(settledSpec.headers, ['Date', 'Document', 'Description', 'Debit', 'Credit']);
    assert.equal(settledSpec.statementMeta?.totalDebit, '6,000.00');
    assert.equal(settledSpec.statementMeta?.totalCredit, '6,000.00');
    assert.equal(settledSpec.statementMeta?.closingDebit, '');
    assert.equal(settledSpec.statementMeta?.closingCredit, '');
    assert.equal(settledSpec.statementMeta?.rows[0]?.credit, '0.00');
    assert.equal(settledSpec.statementMeta?.rows[1]?.debit, '0.00');

    const settledBytes = buildA2PdfBytes(settledSpec);
    const settledText = Array.from(settledBytes, (b) => String.fromCharCode(b)).join('');
    const settledBoxes = extractMediaBoxes(settledText);
    assert.equal(settledBoxes.length, 1);
    assert.equal(settledBoxes[0]?.raw, '/MediaBox [0 0 419.53 595.28]');
    assert.ok((settledBoxes[0]?.w ?? 0) < (settledBoxes[0]?.h ?? 0));
    assert.ok(settledText.includes('0.753 0.753 0.753 rg'), 'Expected #C0C0C0 fill');
    const settledFonts = extractFontSizes(settledText);
    assert.ok(settledFonts.length > 0);
    for (const sz of settledFonts) {
      assert.ok(sz >= 9.5 && sz <= 13, `Expected statement font size in [9.5, 13], got ${sz}pt`);
    }

    // 2. Net Debit case (Dr 10,000.00 / Cr 6,000.00 -> Closing 4,000.00 in Debit, Credit blank)
    const netDrSpec = buildStatementPdfSpec({
      account,
      tab: 'Pending',
      range,
      openingBalancePaise: 1000000,
      periodDrPaise: 0,
      periodCrPaise: 600000,
      closingBalancePaise: 400000,
      pendingCount: 1,
      verifiedCount: 0,
      rows: [
        {
          id: 'r3',
          accountId: account.id,
          date: '2026-04-20',
          voucherLabel: 'RECEIPT / 9',
          counterpartyName: 'Bank',
          side: 'Cr',
          amountPaise: -600000,
          status: 'Pending',
        },
      ],
    });
    assert.equal(netDrSpec.statementMeta?.rows[0]?.description, 'Opening Balance');
    assert.equal(netDrSpec.statementMeta?.rows[0]?.debit, '10,000.00');
    assert.equal(netDrSpec.statementMeta?.rows[0]?.credit, '0.00');
    assert.equal(netDrSpec.statementMeta?.totalDebit, '10,000.00');
    assert.equal(netDrSpec.statementMeta?.totalCredit, '6,000.00');
    assert.equal(netDrSpec.statementMeta?.closingDebit, '4,000.00');
    assert.equal(netDrSpec.statementMeta?.closingCredit, '');

    // 3. Net Credit case (Dr 6,000.00 / Cr 10,000.00 -> Closing 4,000.00 in Credit, Debit blank)
    const netCrSpec = buildStatementPdfSpec({
      account,
      tab: 'Pending',
      range,
      openingBalancePaise: 0,
      periodDrPaise: 600000,
      periodCrPaise: 1000000,
      closingBalancePaise: -400000,
      pendingCount: 2,
      verifiedCount: 0,
      rows: [
        {
          id: 'r4',
          accountId: account.id,
          date: '2026-04-10',
          voucherLabel: 'SALES / 10035',
          counterpartyName: 'Sales A/c.',
          side: 'Dr',
          amountPaise: 600000,
          status: 'Pending',
        },
        {
          id: 'r5',
          accountId: account.id,
          date: '2026-04-15',
          voucherLabel: 'RECEIPT / 12',
          counterpartyName: 'Advance Online',
          side: 'Cr',
          amountPaise: -1000000,
          status: 'Pending',
        },
      ],
    });
    assert.equal(netCrSpec.statementMeta?.totalDebit, '6,000.00');
    assert.equal(netCrSpec.statementMeta?.totalCredit, '10,000.00');
    assert.equal(netCrSpec.statementMeta?.closingDebit, '');
    assert.equal(netCrSpec.statementMeta?.closingCredit, '4,000.00');

    // 4. Multi-page pagination repeats title & header, shows Total/Closing on final page only
    const manyStmtRows = Array.from({ length: 32 }, (_, idx) => ({
      id: `mr-${idx}`,
      accountId: account.id,
      date: '2026-05-01' as const,
      voucherLabel: `SALES / ${1000 + idx}`,
      counterpartyName: `Sales A/c. Row ${idx + 1}`,
      side: 'Dr' as const,
      amountPaise: 10000,
      status: 'Pending' as const,
    }));
    const multiSpec = buildStatementPdfSpec({
      account,
      tab: 'Pending',
      range,
      openingBalancePaise: 0,
      periodDrPaise: 320000,
      periodCrPaise: 0,
      closingBalancePaise: 320000,
      pendingCount: 32,
      verifiedCount: 0,
      rows: manyStmtRows,
    });
    const multiBytes = buildA2PdfBytes(multiSpec);
    const multiText = Array.from(multiBytes, (b) => String.fromCharCode(b)).join('');
    const multiBoxes = extractMediaBoxes(multiText);
    assert.ok(multiBoxes.length >= 2, `Expected >=2 pages for 32 rows, got ${multiBoxes.length}`);
    for (const box of multiBoxes) {
      assert.equal(box.raw, '/MediaBox [0 0 419.53 595.28]');
      assert.ok(box.w < box.h);
    }
    const closingMatches = multiText.match(/\(Closing Balance\) Tj/g) ?? [];
    assert.equal(closingMatches.length, 1);
  });

  it('generates multi-page A2 PDFs with exact 420x594mm portrait and 594x420mm landscape MediaBox on every page', () => {
    const manyRows = Array.from({ length: 150 }, (_, idx) => [
      `2026-04-${String((idx % 28) + 1).padStart(2, '0')}`,
      `SL/${idx + 1}`,
      `Customer Row ${idx + 1}`,
      `Rs. ${(idx + 1) * 100}.00 Dr`,
    ]);

    const portraitBytes = buildA2PdfBytes({
      title: 'Akhata - Multi-page Statement',
      subtitle: 'Demo Traders (Pending)',
      metaLines: ['Period: 01/04/2026 to 31/12/2026'],
      headers: ['Date', 'Doc #', 'Particulars', 'Amount'],
      rows: manyRows,
      totalsRows: [['Closing Balance', '', '', 'Rs. 1,13,25,000.00 Dr']],
      orientation: 'portrait',
    });
    const portraitText = Array.from(portraitBytes, (b) => String.fromCharCode(b)).join('');
    assert.ok(portraitText.startsWith('%PDF-1.4\n'));
    assert.ok(portraitText.trimEnd().endsWith('%%EOF'));

    const portraitBoxes = portraitText.match(/\/MediaBox \[[^\]]+\]/g) ?? [];
    assert.ok(portraitBoxes.length >= 2, `Expected >=2 portrait pages, got ${portraitBoxes.length}`);
    for (const box of portraitBoxes) {
      assert.equal(box, '/MediaBox [0 0 1190.55 1683.78]');
    }

    const landscapeBytes = buildA2PdfBytes({
      title: 'Akhata - Multi-page Balances',
      subtitle: 'Period: 01/04/2026 to 31/12/2026',
      headers: ['Account', 'Group', 'Closing Balance'],
      rows: manyRows.map((r) => [r[2], 'Debtors', r[3]]),
      totalsRows: [['Total (150)', 'Dr / (Cr)', 'Dr Rs. 1,13,25,000.00']],
      orientation: 'landscape',
    });
    const landscapeText = Array.from(landscapeBytes, (b) => String.fromCharCode(b)).join('');
    assert.ok(landscapeText.startsWith('%PDF-1.4\n'));
    assert.ok(landscapeText.trimEnd().endsWith('%%EOF'));

    const landscapeBoxes = landscapeText.match(/\/MediaBox \[[^\]]+\]/g) ?? [];
    assert.ok(landscapeBoxes.length >= 3, `Expected >=3 landscape pages, got ${landscapeBoxes.length}`);
    for (const box of landscapeBoxes) {
      assert.equal(box, '/MediaBox [0 0 1683.78 1190.55]');
    }
  });
});
