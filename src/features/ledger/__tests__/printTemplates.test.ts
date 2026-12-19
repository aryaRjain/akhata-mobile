import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildA2PdfBytes } from '../a2PdfGenerator';
import { computeAccountStatement } from '../ledgerMath';
import {
  buildBalancesPrintHtml,
  buildSalesPurchasePrintHtml,
  buildStatementPrintHtml,
  computeBalancesGroupSummary,
} from '../printTemplates';
import { computeBalancesReport, summarizeBalancesRows } from '../reportsMath';
import { cloneSampleData } from '../sampleData';

describe('PDF, Print, and Balances Summary templates', () => {
  it('builds escaped HTML for Statement PDF, Balances PDF, and multi-copy Sales/Purchase Print', () => {
    const sample = cloneSampleData();
    const acc = sample.accounts[0];
    assert.ok(acc);
    const range = { from: '2026-04-01' as const, to: '2026-12-31' as const };
    const stmt = computeAccountStatement(acc, sample.vouchers, range, 'Pending');

    const stmtHtml = buildStatementPrintHtml(stmt);
    assert.ok(stmtHtml.includes('Akhata — Account Statement'));
    assert.ok(stmtHtml.includes(acc.name));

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

    const groupSummary = computeBalancesGroupSummary(balRows);
    assert.ok(groupSummary.length > 0);
    const totalCount = groupSummary.reduce((s, g) => s + g.count, 0);
    assert.equal(totalCount, balRows.length);

    const tx = sample.txVouchers[0];
    assert.ok(tx);
    const invoiceHtml = buildSalesPurchasePrintHtml({
      kind: 'Sales',
      docNumber: tx.docNumber,
      date: tx.date,
      partyName: 'A & B <Traders>',
      clientDocNo: '',
      clientDocDate: null,
      lines: tx.lines,
      narration: tx.narration,
      totalUnitsScaled: tx.totalUnitsScaled,
      totalAmountPaise: tx.totalAmountPaise,
      copies: 2,
      printer: 'Thermal',
    });
    assert.ok(invoiceHtml.includes('Copy 1/2'));
    assert.ok(invoiceHtml.includes('Copy 2/2'));
    assert.ok(stmtHtml.includes('size: 420mm 594mm'));
    assert.ok(balHtml.includes('size: 594mm 420mm'));
    assert.ok(invoiceHtml.includes('size: 420mm 594mm'));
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
