import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deleteJvVoucher,
  evaluateJvLineDraft,
  filterJvVouchers,
  isAccountLinkedToJvOrUchlak,
  saveJvVoucher,
  saveUchlakVoucher,
  summarizeJvLines,
  summarizeUchlakTabLines,
} from '../jvUchlak';
import { computeAccountStatement, formatSignedBalance } from '../ledgerMath';
import { deleteAccountRecord, isAccountLinkedToVouchers, saveAccountRecord } from '../masterData';
import { formatPaiseFixed2 } from '../salesPurchase';
import { cloneSampleData } from '../sampleData';

describe('JV (S-11, M-08): balanced vs unbalanced, Direct Transfer, & CRUD', () => {
  const { accounts, vouchers, txVouchers, cashBankVouchers, jvVouchers, uchlakVouchers } =
    cloneSampleData();

  it('requires one positive amount on either Debit or Credit in M-08', () => {
    assert.equal(
      evaluateJvLineDraft({ accountId: null, debitText: '100', creditText: '0.0' }).valid,
      false,
    );
    assert.equal(
      evaluateJvLineDraft({ accountId: 'acc-demo-traders', debitText: '0.0', creditText: '0.0' })
        .valid,
      false,
    );
    assert.equal(
      evaluateJvLineDraft({ accountId: 'acc-demo-traders', debitText: '100', creditText: '50' })
        .valid,
      false,
    );

    const dr = evaluateJvLineDraft({
      accountId: 'acc-demo-traders',
      debitText: '100.00',
      creditText: '0.0',
    });
    assert.equal(dr.valid, true);
    assert.equal(dr.side, 'Debit');
    assert.equal(dr.amountPaise, 100_00);
  });

  it('saves 100 Dr / 100 Cr, blocks 100 Dr / 99 Cr explaining ₹1.00 difference, and updates same JV on repeated Save', () => {
    // 100 Dr / 99 Cr must fail without mutating input list and explain ₹ 1.00 difference
    const unbalanced = saveJvVoucher(jvVouchers, {
      id: null,
      date: '2026-12-15',
      directTransfer: false,
      narration: 'Unbalanced draft',
      lines: [
        {
          id: 'l1',
          accountId: 'acc-demo-traders',
          accountName: 'Demo Traders',
          side: 'Debit',
          amountPaise: 100_00,
        },
        {
          id: 'l2',
          accountId: 'acc-sales-revenue',
          accountName: 'Wholesale Sales Revenue',
          side: 'Credit',
          amountPaise: 99_00,
        },
      ],
    });
    assert.equal(unbalanced.ok, false);
    if (unbalanced.ok) return;
    assert.ok(unbalanced.error.includes('1.00'));
    assert.equal(
      summarizeJvLines([
        {
          id: 'l1',
          accountId: 'acc-demo-traders',
          accountName: 'Demo Traders',
          side: 'Debit',
          amountPaise: 100_00,
        },
        {
          id: 'l2',
          accountId: 'acc-sales-revenue',
          accountName: 'Wholesale Sales Revenue',
          side: 'Credit',
          amountPaise: 99_00,
        },
      ]).differencePaise,
      100,
    );

    // 100 Dr / 100 Cr saves cleanly with directTransfer preserved as selection only
    const balanced = saveJvVoucher(jvVouchers, {
      id: null,
      date: '2026-12-15',
      directTransfer: true,
      narration: 'Balanced 100/100',
      lines: [
        {
          id: 'l1',
          accountId: 'acc-demo-traders',
          accountName: 'Demo Traders',
          side: 'Debit',
          amountPaise: 100_00,
        },
        {
          id: 'l2',
          accountId: 'acc-sales-revenue',
          accountName: 'Wholesale Sales Revenue',
          side: 'Credit',
          amountPaise: 100_00,
        },
      ],
    });
    assert.equal(balanced.ok, true);
    if (!balanced.ok) return;
    assert.equal(balanced.voucher.status, 'Non Verified');
    assert.equal(balanced.voucher.directTransfer, true);
    assert.equal(balanced.voucher.totalDebitPaise, 100_00);
    assert.equal(balanced.voucher.totalCreditPaise, 100_00);

    // Repeated Save updates the same record
    const updated = saveJvVoucher(balanced.vouchers, {
      id: balanced.voucher.id,
      date: '2026-12-15',
      directTransfer: false,
      narration: 'Updated narration',
      lines: balanced.voucher.lines,
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;
    assert.equal(updated.vouchers.length, balanced.vouchers.length);
    assert.equal(updated.voucher.id, balanced.voucher.id);
    assert.equal(updated.voucher.docNumber, balanced.voucher.docNumber);

    const listDec = filterJvVouchers(updated.vouchers, {
      monthChip: 'Dec 26',
      status: 'Non Verified',
    });
    assert.equal(listDec.nonVerifiedCount, 2);

    const deleted = deleteJvVoucher(updated.vouchers, balanced.voucher.id);
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    assert.equal(deleted.vouchers.length, jvVouchers.length);
  });

  it('protects JV accounts from deletion and keeps Phase 3A statements untouched', () => {
    assert.equal(
      isAccountLinkedToJvOrUchlak('acc-office-freight', jvVouchers, uchlakVouchers),
      true,
    );
    assert.equal(
      deleteAccountRecord(
        accounts,
        vouchers,
        'acc-office-freight',
        txVouchers,
        cashBankVouchers,
        jvVouchers,
        uchlakVouchers,
      ).ok,
      false,
    );

    const demo = accounts.find((a) => a.id === 'acc-demo-traders');
    assert.ok(demo);
    const stmt = computeAccountStatement(
      demo,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.deepEqual(formatSignedBalance(stmt.closingBalancePaise), {
      formatted: '135',
      side: 'Dr',
    });
  });
});

describe('Uchlak (S-12): Jama/Udhar tab isolation, YYYY-MM-DD date & single Save', () => {
  const { accounts, vouchers, txVouchers, cashBankVouchers, jvVouchers, uchlakVouchers } =
    cloneSampleData();

  it('keeps Jama and Udhar rows and totals distinct and updates same Uchlak voucher on repeated Save', () => {
    const cashAcc = accounts.find((a) => a.id === 'acc-cash-main') ?? null;
    assert.ok(cashAcc);

    const jamaLines = [
      {
        id: 'j1',
        accountId: 'acc-demo-traders',
        accountName: 'Demo Traders',
        amountPaise: 300_25,
      },
    ];
    const udharLines = [
      {
        id: 'u1',
        accountId: 'acc-narmada-mart',
        accountName: 'Narmada Retail Mart',
        amountPaise: 125_50,
      },
    ];

    assert.equal(formatPaiseFixed2(summarizeUchlakTabLines(jamaLines).totalPaise), '300.25');
    assert.equal(formatPaiseFixed2(summarizeUchlakTabLines(udharLines).totalPaise), '125.50');

    const saved = saveUchlakVoucher(uchlakVouchers, {
      id: null,
      date: '2026-12-15',
      bankCashAccount: cashAcc,
      jamaLines,
      udharLines,
      narration: 'Both tabs saved',
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;

    assert.equal(saved.voucher.date, '2026-12-15');
    assert.equal(saved.voucher.jamaLines.length, 1);
    assert.equal(saved.voucher.udharLines.length, 1);
    assert.equal(saved.voucher.jamaTotalPaise, 300_25);
    assert.equal(saved.voucher.udharTotalPaise, 125_50);

    // Repeated Save updates the same record without losing either tab
    const resaved = saveUchlakVoucher(saved.vouchers, {
      id: saved.voucher.id,
      date: '2026-12-15',
      bankCashAccount: cashAcc,
      jamaLines,
      udharLines,
      narration: 'Updated narration',
    });
    assert.equal(resaved.ok, true);
    if (!resaved.ok) return;
    assert.equal(resaved.vouchers.length, saved.vouchers.length);
    assert.equal(resaved.voucher.id, saved.voucher.id);
    assert.equal(resaved.voucher.jamaLines.length, 1);
    assert.equal(resaved.voucher.udharLines.length, 1);
  });

  it('protects accounts referenced in Uchlak Jama/Udhar while allowing unlinked deletions', () => {
    assert.equal(
      isAccountLinkedToVouchers(
        'acc-mehta-logistics',
        vouchers,
        txVouchers,
        cashBankVouchers,
        jvVouchers,
        uchlakVouchers,
      ),
      true,
    );

    const tempAcc = saveAccountRecord(accounts, {
      id: null,
      name: 'Temp Uchlak Check',
      nickName: '',
      phoneNumbers: [],
      gstNumber: '',
      group: 'Bank & Cash A/c.',
      openingBalanceText: '0',
      openingSide: 'Dr',
    });
    assert.equal(tempAcc.ok, true);
    if (!tempAcc.ok) return;
    assert.equal(
      deleteAccountRecord(
        tempAcc.records,
        vouchers,
        tempAcc.record.id,
        txVouchers,
        cashBankVouchers,
        jvVouchers,
        uchlakVouchers,
      ).ok,
      true,
    );
  });
});
