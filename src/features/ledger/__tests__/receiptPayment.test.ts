import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeAccountStatement, filterAccounts, formatSignedBalance } from '../ledgerMath';
import {
  deleteAccountRecord,
  isAccountLinkedToVouchers,
  resolveBackNavigationDecision,
  resolveListPickAction,
  saveAccountRecord,
} from '../masterData';
import {
  deleteCashBankVoucher,
  evaluateCashBankLineDraft,
  filterCashBankVouchers,
  formatM07BalanceDisplay,
  getPreviewAccountBalancePaise,
  isAccountLinkedToCashBankVouchers,
  saveCashBankVoucher,
  summarizeCashBankLines,
} from '../receiptPayment';
import { formatPaiseFixed2 } from '../salesPurchase';
import { cloneSampleData } from '../sampleData';

describe('Receipt & Payment line validation, integer paise & M-07 balance (S-09, S-10, M-07)', () => {
  const { accounts, vouchers } = cloneSampleData();

  it('requires positive line amounts and totals 100.25 + 49.75 = 150.00 in integer paise', () => {
    assert.equal(
      evaluateCashBankLineDraft({ accountId: null, amountText: '100.00' }).valid,
      false,
    );
    assert.equal(
      evaluateCashBankLineDraft({ accountId: 'acc-demo-traders', amountText: '0' }).valid,
      false,
    );
    assert.equal(
      evaluateCashBankLineDraft({ accountId: 'acc-demo-traders', amountText: '.00' }).valid,
      false,
    );

    const line1 = evaluateCashBankLineDraft({
      accountId: 'acc-demo-traders',
      amountText: '100.25',
    });
    const line2 = evaluateCashBankLineDraft({
      accountId: 'acc-narmada-mart',
      amountText: '49.75',
    });
    assert.equal(line1.valid, true);
    assert.equal(line2.valid, true);
    assert.equal(line1.amountPaise, 10025);
    assert.equal(line2.amountPaise, 4975);

    const summary = summarizeCashBankLines([
      {
        id: 'l1',
        accountId: 'acc-demo-traders',
        accountName: 'Demo Traders',
        amountPaise: line1.amountPaise,
      },
      {
        id: 'l2',
        accountId: 'acc-narmada-mart',
        accountName: 'Narmada Retail Mart',
        amountPaise: line2.amountPaise,
      },
    ]);
    assert.equal(summary.count, 2);
    assert.equal(summary.totalAmountPaise, 15000);
    assert.equal(formatPaiseFixed2(summary.totalAmountPaise), '150.00');
  });

  it('computes M-07 preview balance cleanly and restricts Bank/Cash accounts', () => {
    const demo = accounts.find((a) => a.id === 'acc-demo-traders') ?? null;
    const bal = getPreviewAccountBalancePaise(demo, vouchers, '2026-12-15');
    assert.equal(bal, 135_00);
    assert.equal(formatM07BalanceDisplay(bal), '135.00 Dr');
    assert.equal(formatM07BalanceDisplay(0), '0.00');

    const bankCashAccounts = filterAccounts(accounts, {
      query: '',
      groupChip: 'Bank/Cash',
      favoritesOnly: false,
      letterFilter: null,
    });
    assert.ok(bankCashAccounts.length >= 2);
    assert.ok(bankCashAccounts.every((a) => a.group === 'Bank & Cash A/c.'));
  });
});

describe('Receipt & Payment CRUD, list separation, reference protection & Phase 3A/3C.1 isolation', () => {
  const { accounts, vouchers, txVouchers, cashBankVouchers } = cloneSampleData();

  it('enforces Bank & Cash header account, updates same voucher on repeated Save, and isolates Receipt/Payment lists', () => {
    const cashAcc = accounts.find((a) => a.id === 'acc-cash-main') ?? null;
    const demoParty = accounts.find((a) => a.id === 'acc-demo-traders') ?? null;
    assert.ok(cashAcc && demoParty);

    // Rejects non-Bank/Cash header account
    const invalidHeader = saveCashBankVoucher(cashBankVouchers, {
      id: null,
      kind: 'Receipt',
      date: '2026-12-15',
      bankCashAccount: demoParty,
      lines: [
        {
          id: 'l1',
          accountId: demoParty.id,
          accountName: demoParty.name,
          amountPaise: 5000,
        },
      ],
      narration: 'Invalid header test',
    });
    assert.equal(invalidHeader.ok, false);

    // First Save creates new Receipt as Non Verified
    const firstSave = saveCashBankVoucher(cashBankVouchers, {
      id: null,
      kind: 'Receipt',
      date: '2026-12-15',
      bankCashAccount: cashAcc,
      lines: [
        {
          id: 'l1',
          accountId: 'acc-demo-traders',
          accountName: 'Demo Traders',
          amountPaise: 10025,
        },
        {
          id: 'l2',
          accountId: 'acc-narmada-mart',
          accountName: 'Narmada Retail Mart',
          amountPaise: 4975,
        },
      ],
      narration: 'Afternoon receipt',
    });
    assert.equal(firstSave.ok, true);
    if (!firstSave.ok) return;

    assert.equal(firstSave.voucher.status, 'Non Verified');
    assert.equal(firstSave.voucher.totalAmountPaise, 15000);
    const savedId = firstSave.voucher.id;
    const savedDocNo = firstSave.voucher.docNumber;

    // Saving twice updates the exact same voucher without duplication
    const secondSave = saveCashBankVoucher(firstSave.vouchers, {
      id: savedId,
      kind: 'Receipt',
      date: '2026-12-15',
      bankCashAccount: cashAcc,
      lines: firstSave.voucher.lines,
      narration: 'Edited narration',
    });
    assert.equal(secondSave.ok, true);
    if (!secondSave.ok) return;

    assert.equal(secondSave.vouchers.length, firstSave.vouchers.length);
    assert.equal(secondSave.voucher.id, savedId);
    assert.equal(secondSave.voucher.docNumber, savedDocNo);
    assert.equal(secondSave.voucher.narration, 'Edited narration');

    // Payment list does not contain the saved Receipt
    const paymentList = filterCashBankVouchers(secondSave.vouchers, {
      kind: 'Payment',
      monthChip: 'All',
      status: 'Non Verified',
    });
    assert.equal(
      paymentList.rows.some((r) => r.id === savedId),
      false,
    );

    // Delete removes only the targeted voucher
    const deleted = deleteCashBankVoucher(secondSave.vouchers, savedId, 'Receipt');
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    assert.equal(deleted.vouchers.length, cashBankVouchers.length);
  });

  it('protects every account referenced by Receipt/Payment and preserves Phase 3A/3C.1 examples', () => {
    // Bank header account & line-item account are both protected
    assert.equal(isAccountLinkedToCashBankVouchers('acc-city-bank', cashBankVouchers), true);
    assert.equal(
      isAccountLinkedToVouchers('acc-city-bank', vouchers, txVouchers, cashBankVouchers),
      true,
    );
    assert.equal(
      deleteAccountRecord(accounts, vouchers, 'acc-city-bank', txVouchers, cashBankVouchers)
        .ok,
      false,
    );

    assert.equal(
      isAccountLinkedToCashBankVouchers('acc-mehta-logistics', cashBankVouchers),
      true,
    );
    assert.equal(
      deleteAccountRecord(
        accounts,
        vouchers,
        'acc-mehta-logistics',
        txVouchers,
        cashBankVouchers,
      ).ok,
      false,
    );

    // Unreferenced new account can still be deleted
    const createdAcc = saveAccountRecord(accounts, {
      id: null,
      name: 'Unlinked Cash Test',
      nickName: '',
      phoneNumbers: [],
      gstNumber: '',
      group: 'Bank & Cash A/c.',
      openingBalanceText: '0',
      openingSide: 'Dr',
    });
    assert.equal(createdAcc.ok, true);
    if (!createdAcc.ok) return;
    assert.equal(
      deleteAccountRecord(
        createdAcc.records,
        vouchers,
        createdAcc.record.id,
        txVouchers,
        cashBankVouchers,
      ).ok,
      true,
    );

    // Same-ID List re-pick & Back guard regressions
    assert.equal(resolveListPickAction('cb-rec-301', 'cb-rec-301', true), 'keep-current-draft');
    assert.equal(
      resolveBackNavigationDecision({ hasOpenModal: true, isDirty: true }),
      'dismiss-modal',
    );

    // Phase 3A statements & Phase 3C.1 Sales/Purchase remain untouched
    const demo = accounts.find((a) => a.id === 'acc-demo-traders');
    const apex = accounts.find((a) => a.id === 'acc-apex-wholesale');
    assert.ok(demo && apex);
    const demoStmt = computeAccountStatement(
      demo,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.deepEqual(formatSignedBalance(demoStmt.closingBalancePaise), {
      formatted: '135',
      side: 'Dr',
    });
    const apexStmt = computeAccountStatement(
      apex,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Verified',
    );
    assert.deepEqual(formatSignedBalance(apexStmt.closingBalancePaise), {
      formatted: '25',
      side: 'Cr',
    });
    assert.equal(txVouchers.length, 4);
  });
});
