import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeBalancesReport,
  filterBalancesRows,
  formatBalanceCardAmount,
  getDefaultBalancesDateRange,
  getFinancialYearMonths,
  summarizeBalancesRows,
} from '../reportsMath';
import { cloneSampleData } from '../sampleData';

describe('Registers (S-15) & Balances Filter defaults (S-16)', () => {
  it('generates April-March FY months for Registers and 1-year lookback for Balances', () => {
    const months = getFinancialYearMonths('2026-12-15');
    assert.equal(months.length, 12);
    assert.equal(months[0]?.label, 'Apr 2026');
    assert.equal(months[11]?.label, 'Mar 2027');

    assert.deepEqual(getDefaultBalancesDateRange('2026-12-15'), {
      from: '2025-12-15',
      to: '2026-12-15',
    });
    // Leap day clamps cleanly
    assert.deepEqual(getDefaultBalancesDateRange('2024-02-29'), {
      from: '2023-02-28',
      to: '2024-02-29',
    });
  });
});

describe('Balances calculation (S-17): opening roll-forward, boundaries, sign & combined filters', () => {
  const { accounts, vouchers } = cloneSampleData();

  it('computes positive, negative, and zero balances, counting each opening balance once', () => {
    const rows = computeBalancesReport(
      accounts,
      vouchers,
      { from: '2025-12-15', to: '2026-12-15' },
      'All',
    );

    const demo = rows.find((r) => r.account.id === 'acc-demo-traders');
    const apex = rows.find((r) => r.account.id === 'acc-apex-wholesale');
    const empty = rows.find((r) => r.account.id === 'acc-empty-horizon');
    const narmada = rows.find((r) => r.account.id === 'acc-narmada-mart');
    assert.ok(demo && apex && empty && narmada);

    // Demo Traders: 100 Dr opening + 75 Dr - 40 Cr = 135 Dr
    assert.equal(demo.closingBalancePaise, 135_00);
    assert.deepEqual(formatBalanceCardAmount(demo.closingBalancePaise), {
      text: '₹ 135',
      side: 'Dr',
    });

    // Apex Wholesale Co.: 0 opening - 25 Cr = -25_00
    assert.equal(apex.closingBalancePaise, -25_00);
    assert.deepEqual(formatBalanceCardAmount(apex.closingBalancePaise), {
      text: '₹ 25',
      side: 'Cr',
    });

    // Empty Horizon: 0 -> "₹ 0" with no badge
    assert.equal(empty.closingBalancePaise, 0);
    assert.deepEqual(formatBalanceCardAmount(empty.closingBalancePaise), {
      text: '₹ 0',
      side: null,
    });

    // Narmada Retail Mart: 5,000 Dr opening (counted once) + 1,000 Dr (31/03) + 2,500 Dr (01/04) - 1,500 Cr (15/11 Verified) = 7,000 Dr
    assert.equal(narmada.closingBalancePaise, 7_000_00);
  });

  it('rolls pre-period entries into openingAtFrom and respects inclusive date boundaries', () => {
    // From 2026-06-01 rolls Demo Traders 10/05 sale (75 Dr) into openingAtFrom (175 Dr), leaving 40 Cr in period -> 135 Dr
    const rolled = computeBalancesReport(
      accounts,
      vouchers,
      { from: '2026-06-01', to: '2026-12-15' },
      'All',
    );
    const demoRolled = rolled.find((r) => r.account.id === 'acc-demo-traders');
    assert.ok(demoRolled);
    assert.equal(demoRolled.openingAtFromPaise, 175_00);
    assert.equal(demoRolled.periodDrPaise, 0);
    assert.equal(demoRolled.periodCrPaise, 40_00);
    assert.equal(demoRolled.closingBalancePaise, 135_00);

    // Exact boundary check on Bharat Heritage (2026-08-05 and 2026-10-20)
    const boundary = computeBalancesReport(
      accounts,
      vouchers,
      { from: '2026-08-05', to: '2026-10-20' },
      'All',
    );
    const bharat = boundary.find((r) => r.account.id === 'acc-bharat-long');
    assert.ok(bharat);
    assert.equal(bharat.periodDrPaise, 123_456_78);
    assert.equal(bharat.periodCrPaise, 23_456_78);
    assert.equal(bharat.closingBalancePaise, 100_000_00);
  });

  it('combines search, group, sign, and letter filters and totals visible rows only', () => {
    const allRows = computeBalancesReport(
      accounts,
      vouchers,
      { from: '2025-12-15', to: '2026-12-15' },
      'All',
    );

    const debtorsDr = filterBalancesRows(allRows, {
      query: '',
      groupChip: 'Debtors',
      signFilter: '> 0',
      letterFilter: null,
    });
    assert.ok(debtorsDr.length > 0);
    assert.ok(debtorsDr.every((r) => r.closingBalancePaise > 0));
    const debtorsSummary = summarizeBalancesRows(debtorsDr);
    assert.equal(debtorsSummary.count, debtorsDr.length);
    assert.equal(debtorsSummary.totalCrPaise, 0);
    assert.ok(debtorsSummary.totalDrPaise > 0);

    const creditorsCr = filterBalancesRows(allRows, {
      query: 'Apex',
      groupChip: 'Creditors',
      signFilter: '< 0',
      letterFilter: 'A',
    });
    assert.equal(creditorsCr.length, 1);
    assert.equal(creditorsCr[0]?.account.id, 'acc-apex-wholesale');
    assert.deepEqual(summarizeBalancesRows(creditorsCr), {
      count: 1,
      totalDrPaise: 0,
      totalCrPaise: 25_00,
    });

    const zeroRows = filterBalancesRows(allRows, {
      query: 'Empty',
      groupChip: 'Debtors',
      signFilter: '= 0',
      letterFilter: null,
    });
    assert.equal(zeroRows.length, 1);
    assert.deepEqual(summarizeBalancesRows(zeroRows), {
      count: 1,
      totalDrPaise: 0,
      totalCrPaise: 0,
    });

    // Empty result returns 0 totals
    const none = filterBalancesRows(allRows, {
      query: 'NoSuchPartyXYZ',
      groupChip: 'All',
      signFilter: 'All',
      letterFilter: null,
    });
    assert.equal(none.length, 0);
    assert.deepEqual(summarizeBalancesRows(none), {
      count: 0,
      totalDrPaise: 0,
      totalCrPaise: 0,
    });
  });
});
