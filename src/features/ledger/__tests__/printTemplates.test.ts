import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
    assert.ok(invoiceHtml.includes('A &amp; B &lt;Traders&gt;'));
  });
});
