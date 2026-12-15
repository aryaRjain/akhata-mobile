import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeAccountStatement,
  filterAccounts,
  formatDisplayDate,
  formatIndianAmount,
  formatShortDate,
  formatSignedBalance,
  getDefaultLedgerDateRange,
  isValidDateRange,
} from '../ledgerMath';
import { cloneSampleData } from '../sampleData';
import type { AccountRecord } from '../types';

describe('Calendar days & default financial year range', () => {
  it('computes default FY range from most recent April 1 through fixed local date', () => {
    assert.deepEqual(getDefaultLedgerDateRange('2026-12-15'), {
      from: '2026-04-01',
      to: '2026-12-15',
    });
    // March 31 still belongs to FY starting previous April 1
    assert.deepEqual(getDefaultLedgerDateRange('2026-03-31'), {
      from: '2025-04-01',
      to: '2026-03-31',
    });
    // April 1 starts the new FY
    assert.deepEqual(getDefaultLedgerDateRange('2026-04-01'), {
      from: '2026-04-01',
      to: '2026-04-01',
    });
  });

  it('formats dates without timezone shifts and prevents inverted ranges', () => {
    assert.equal(formatDisplayDate('2026-04-01'), '01/04/2026');
    assert.equal(formatShortDate('2026-05-10'), '10/05');
    assert.equal(isValidDateRange({ from: '2026-04-01', to: '2026-12-15' }), true);
    assert.equal(isValidDateRange({ from: '2026-05-01', to: '2026-04-01' }), false);
  });
});

describe('Indian number grouping & integer paise formatting', () => {
  it('formats whole rupees and fractional paise accurately', () => {
    assert.equal(formatIndianAmount(0), '0');
    assert.equal(formatIndianAmount(100_00), '100');
    assert.equal(formatIndianAmount(646_667_00), '6,46,667');
    assert.equal(formatIndianAmount(123_456_78), '1,23,456.78');
  });

  it('formats zero opening balance as 0 Cr on statement', () => {
    assert.deepEqual(formatSignedBalance(0), { formatted: '0', side: 'Cr' });
    assert.deepEqual(formatSignedBalance(135_00), { formatted: '135', side: 'Dr' });
    assert.deepEqual(formatSignedBalance(-25_00), { formatted: '25', side: 'Cr' });
  });
});

describe('Demo statement calculations (synthetic rules)', () => {
  const { accounts, vouchers } = cloneSampleData();
  const findAcc = (id: string): AccountRecord => {
    const found = accounts.find((a) => a.id === id);
    if (!found) {
      throw new Error(`Missing sample account ${id}`);
    }
    return found;
  };

  it('computes Demo Traders Pending statement: 100 Dr + 75 Dr - 40 Cr = 135 Dr', () => {
    const demo = findAcc('acc-demo-traders');
    const stmt = computeAccountStatement(
      demo,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.equal(stmt.openingBalancePaise, 100_00);
    assert.equal(stmt.rows.length, 2);
    assert.equal(stmt.pendingCount, 2);
    assert.equal(stmt.verifiedCount, 0);
    // Movement totals exclude the 100 Dr opening balance
    assert.equal(stmt.periodDrPaise, 75_00);
    assert.equal(stmt.periodCrPaise, 40_00);
    assert.equal(stmt.closingBalancePaise, 135_00);
  });

  it('rolls pre-period sale into opening (175 Dr) without double counting when range starts after sale', () => {
    const demo = findAcc('acc-demo-traders');
    const stmt = computeAccountStatement(
      demo,
      vouchers,
      { from: '2026-06-01', to: '2026-12-15' },
      'Pending',
    );
    assert.equal(stmt.openingBalancePaise, 175_00);
    assert.equal(stmt.rows.length, 1);
    assert.equal(stmt.periodDrPaise, 0);
    assert.equal(stmt.periodCrPaise, 40_00);
    assert.equal(stmt.closingBalancePaise, 135_00);
  });

  it('computes Verified example with 0 Cr opening and 25 Cr movement -> 25 Cr closing, isolated from Pending', () => {
    const apex = findAcc('acc-apex-wholesale');
    const verifiedStmt = computeAccountStatement(
      apex,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Verified',
    );
    assert.equal(verifiedStmt.openingBalancePaise, 0);
    assert.deepEqual(formatSignedBalance(verifiedStmt.openingBalancePaise), {
      formatted: '0',
      side: 'Cr',
    });
    assert.equal(verifiedStmt.rows.length, 1);
    assert.equal(verifiedStmt.periodDrPaise, 0);
    assert.equal(verifiedStmt.periodCrPaise, 25_00);
    assert.equal(verifiedStmt.closingBalancePaise, -25_00);
    assert.deepEqual(formatSignedBalance(verifiedStmt.closingBalancePaise), {
      formatted: '25',
      side: 'Cr',
    });

    // Pending tab must not include Verified rows
    const pendingStmt = computeAccountStatement(
      apex,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.equal(pendingStmt.rows.length, 0);
    assert.equal(pendingStmt.closingBalancePaise, 0);
  });

  it('keeps Pending and Verified isolated on an account having both statuses and checks 31 March vs 1 April boundary', () => {
    const narmada = findAcc('acc-narmada-mart');
    const pending = computeAccountStatement(
      narmada,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    // 5,000 Dr master opening + 1,000 Dr (2026-03-31) rolled forward = 6,000 Dr opening
    assert.equal(pending.openingBalancePaise, 6_000_00);
    // 2026-04-01 is inclusive on the From boundary
    assert.equal(pending.rows.length, 1);
    assert.equal(pending.rows[0].date, '2026-04-01');
    assert.equal(pending.periodDrPaise, 2_500_00);
    assert.equal(pending.closingBalancePaise, 8_500_00);

    // Verified tab on the same account does not mix with Pending rows
    const verified = computeAccountStatement(
      narmada,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Verified',
    );
    assert.equal(verified.openingBalancePaise, 5_000_00);
    assert.equal(verified.rows.length, 1);
    assert.equal(verified.rows[0].date, '2026-11-15');
    assert.equal(verified.periodCrPaise, 1_500_00);
    assert.equal(verified.closingBalancePaise, 3_500_00);
  });

  it('handles empty account, both exact boundaries, and long account name with 1,23,456.78 paise', () => {
    const emptyAcc = findAcc('acc-empty-horizon');
    const emptyStmt = computeAccountStatement(
      emptyAcc,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.equal(emptyStmt.rows.length, 0);
    assert.equal(emptyStmt.periodDrPaise, 0);
    assert.equal(emptyStmt.periodCrPaise, 0);
    assert.equal(emptyStmt.closingBalancePaise, 0);

    const longAcc = findAcc('acc-bharat-long');
    assert.ok(longAcc.name.length > 40);
    const longStmt = computeAccountStatement(
      longAcc,
      vouchers,
      { from: '2026-08-05', to: '2026-10-20' },
      'Pending',
    );
    // Both exact boundary dates 2026-08-05 and 2026-10-20 are inclusive
    assert.equal(longStmt.rows.length, 2);
    assert.equal(formatIndianAmount(longStmt.periodDrPaise), '1,23,456.78');
    assert.equal(longStmt.closingBalancePaise, 100_000_00);
  });
});

describe('Account picker filtering (search, group, favorites, letter)', () => {
  const { accounts } = cloneSampleData();

  it('has at least 8 fictional records across Debtors, Creditors, and Bank/Cash', () => {
    assert.ok(accounts.length >= 8);
    assert.ok(accounts.some((a) => a.group === 'Sundry Debtors'));
    assert.ok(accounts.some((a) => a.group === 'Sundry Creditors'));
    assert.ok(accounts.some((a) => a.group === 'Bank & Cash A/c.'));
  });

  it('filters by name, nickname, synthetic number, group, favorite, and initial letter', () => {
    assert.equal(
      filterAccounts(accounts, {
        query: '90004',
        groupChip: 'All',
        favoritesOnly: false,
        letterFilter: null,
      })[0]?.id,
      'acc-bharat-long',
    );
    assert.equal(
      filterAccounts(accounts, {
        query: 'Bharat Long',
        groupChip: 'Debtors',
        favoritesOnly: false,
        letterFilter: null,
      }).length,
      1,
    );
    const bankOnly = filterAccounts(accounts, {
      query: '',
      groupChip: 'Bank/Cash',
      favoritesOnly: false,
      letterFilter: null,
    });
    assert.equal(bankOnly.length, 2);
    const favs = filterAccounts(accounts, {
      query: '',
      groupChip: 'All',
      favoritesOnly: true,
      letterFilter: null,
    });
    assert.ok(favs.every((a) => a.isFavorite));
    const letterD = filterAccounts(accounts, {
      query: '',
      groupChip: 'All',
      favoritesOnly: false,
      letterFilter: 'D',
    });
    assert.deepEqual(
      letterD.map((a) => a.name),
      ['Demo Traders'],
    );
  });
});
