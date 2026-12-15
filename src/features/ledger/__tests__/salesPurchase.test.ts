import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeAccountStatement, formatSignedBalance } from '../ledgerMath';
import {
  deleteAccountRecord,
  deleteProductRecord,
  resolveBackNavigationDecision,
  resolveListPickAction,
  saveAccountRecord,
  saveProductRecord,
} from '../masterData';
import {
  calculateSalesPurchaseLine,
  deleteTransactionVoucher,
  evaluateLineItemDraft,
  filterTransactionVouchers,
  formatPackQtyDisplay,
  formatPaiseFixed2,
  getAvailableVoucherMonthChips,
  isAccountLinkedToTransactions,
  isProductLinkedToTransactions,
  saveTransactionVoucher,
  summarizeSalesPurchaseLines,
} from '../salesPurchase';
import { cloneSampleData } from '../sampleData';

describe('Sales & Purchase line-item scaled-integer calculations (S-07, S-08, M-06)', () => {
  it('computes 2 x 3 x 12.50 = 75.00 and 3 x 1.25 x 19.99 = 74.96 in both Sales and Purchase', () => {
    const lineA = evaluateLineItemDraft({
      productId: 'prod-10-kraft',
      boxText: '2',
      qtyText: '3',
      rateText: '12.50',
    });
    assert.equal(lineA.valid, true);
    assert.equal(lineA.unitsScaled, 6000); // 6.00
    assert.equal(lineA.amountPaise, 7500); // 75.00
    assert.equal(formatPaiseFixed2(lineA.amountPaise), '75.00');
    assert.equal(
      formatPackQtyDisplay({ boxScaled: lineA.boxScaled, qtyScaled: lineA.qtyScaled }),
      '2 x 3.0',
    );

    const lineB = evaluateLineItemDraft({
      productId: 'prod-amber-twine',
      boxText: '3',
      qtyText: '1.25',
      rateText: '19.99',
    });
    assert.equal(lineB.valid, true);
    assert.equal(lineB.unitsScaled, 3750); // 3.75
    assert.equal(lineB.amountPaise, 7496); // 74.96 (half-up line level vs 74.97 per pack)
    assert.equal(formatPaiseFixed2(lineB.amountPaise), '74.96');
    assert.equal(
      formatPackQtyDisplay({ boxScaled: lineB.boxScaled, qtyScaled: lineB.qtyScaled }),
      '3 x 1.25',
    );

    // Sum of rounded lines (75.00 + 74.96 = 149.96)
    const totals = summarizeSalesPurchaseLines([
      {
        id: 'l1',
        productId: 'prod-10-kraft',
        productName: 'Item 1',
        shortCode: '101',
        uom: 'CTN',
        boxScaled: lineA.boxScaled,
        qtyScaled: lineA.qtyScaled,
        ratePaise: lineA.ratePaise,
        unitsScaled: lineA.unitsScaled,
        amountPaise: lineA.amountPaise,
      },
      {
        id: 'l2',
        productId: 'prod-amber-twine',
        productName: 'Item 2',
        shortCode: '310',
        uom: 'DOZ',
        boxScaled: lineB.boxScaled,
        qtyScaled: lineB.qtyScaled,
        ratePaise: lineB.ratePaise,
        unitsScaled: lineB.unitsScaled,
        amountPaise: lineB.amountPaise,
      },
    ]);
    assert.equal(totals.count, 2);
    assert.equal(totals.totalUnitsScaled, 9750);
    assert.equal(totals.totalAmountPaise, 14996);
    assert.equal(formatPaiseFixed2(totals.totalAmountPaise), '149.96');
    assert.equal(formatPaiseFixed2(12345678), '1,23,456.78');
  });

  it('rounds .5 paise half-up and validates invalid line inputs', () => {
    // 3 * 1.5 * 1.01 = 4.545 -> 4.55 (455 paise)
    const halfUp = calculateSalesPurchaseLine({
      boxScaled: 300,
      qtyScaled: 1500,
      ratePaise: 101,
    });
    assert.equal(halfUp.amountPaise, 455);

    assert.equal(
      evaluateLineItemDraft({ productId: null, boxText: '1', qtyText: '2', rateText: '10' })
        .valid,
      false,
    );
    assert.equal(
      evaluateLineItemDraft({ productId: 'p1', boxText: '0', qtyText: '2', rateText: '10' })
        .valid,
      false,
    );
    assert.equal(
      evaluateLineItemDraft({ productId: 'p1', boxText: '1', qtyText: '0.0', rateText: '10' })
        .valid,
      false,
    );
  });
});

describe('Sales & Purchase CRUD, status isolation, M-05 filtering & duplicate prevention', () => {
  const { accounts, txVouchers } = cloneSampleData();

  it('keeps Sales and Purchase separate, saves new vouchers as Non Verified, and updates same record on repeated Save', () => {
    const demoParty = accounts.find((a) => a.id === 'acc-demo-traders');
    assert.ok(demoParty);

    const salesLine = evaluateLineItemDraft({
      productId: 'prod-10-kraft',
      boxText: '2',
      qtyText: '3',
      rateText: '12.50',
    });
    assert.equal(salesLine.valid, true);

    const firstSave = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-12-15',
      party: demoParty,
      clientDocNo: '',
      clientDocDate: null,
      narration: 'Initial dispatch',
      lines: [
        {
          id: 'new-1',
          productId: 'prod-10-kraft',
          productName: '10 Ply Kraft Box Sheet',
          shortCode: '101',
          uom: 'CTN',
          boxScaled: salesLine.boxScaled,
          qtyScaled: salesLine.qtyScaled,
          ratePaise: salesLine.ratePaise,
          unitsScaled: salesLine.unitsScaled,
          amountPaise: salesLine.amountPaise,
        },
      ],
    });
    assert.equal(firstSave.ok, true);
    if (!firstSave.ok) return;

    assert.equal(firstSave.voucher.status, 'Non Verified');
    assert.equal(firstSave.voucher.totalAmountPaise, 7500);
    const savedId = firstSave.voucher.id;
    const savedDocNo = firstSave.voucher.docNumber;

    // Repeated Save updates the exact same voucher without creating duplicates
    const secondSave = saveTransactionVoucher(firstSave.vouchers, {
      id: savedId,
      kind: 'Sales',
      date: '2026-12-15',
      party: demoParty,
      clientDocNo: '',
      clientDocDate: null,
      narration: 'Updated narration',
      lines: firstSave.voucher.lines,
    });
    assert.equal(secondSave.ok, true);
    if (!secondSave.ok) return;

    assert.equal(secondSave.vouchers.length, firstSave.vouchers.length);
    assert.equal(secondSave.voucher.id, savedId);
    assert.equal(secondSave.voucher.docNumber, savedDocNo);
    assert.equal(secondSave.voucher.narration, 'Updated narration');

    // Sales never appears inside Purchase M-05 list
    const purchaseList = filterTransactionVouchers(secondSave.vouchers, {
      kind: 'Purchase',
      monthChip: 'All',
      status: 'Non Verified',
    });
    assert.equal(
      purchaseList.rows.some((r) => r.id === savedId),
      false,
    );

    // Month chip & status separation in M-05
    const decSalesNonVer = filterTransactionVouchers(secondSave.vouchers, {
      kind: 'Sales',
      monthChip: 'Dec 26',
      status: 'Non Verified',
    });
    assert.equal(decSalesNonVer.nonVerifiedCount, 2);
    assert.equal(decSalesNonVer.verifiedCount, 0);
    assert.ok(getAvailableVoucherMonthChips(secondSave.vouchers).includes('Dec 26'));

    const deleted = deleteTransactionVoucher(secondSave.vouchers, savedId, 'Sales');
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    assert.equal(deleted.vouchers.length, txVouchers.length);
  });

  it('saves Purchase with Client DocNo & Client Doc Date and computes 74.96 correctly', () => {
    const apex = accounts.find((a) => a.id === 'acc-apex-wholesale');
    assert.ok(apex);

    const purchLine = evaluateLineItemDraft({
      productId: 'prod-amber-twine',
      boxText: '3',
      qtyText: '1.25',
      rateText: '19.99',
    });
    assert.equal(purchLine.valid, true);

    const saved = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-12-15',
      party: apex,
      clientDocNo: 'INV-778',
      clientDocDate: '2026-12-14',
      narration: 'Purchase bill',
      lines: [
        {
          id: 'p-line-1',
          productId: 'prod-amber-twine',
          productName: 'Amber Cotton Binding Twine',
          shortCode: '310',
          uom: 'DOZ',
          boxScaled: purchLine.boxScaled,
          qtyScaled: purchLine.qtyScaled,
          ratePaise: purchLine.ratePaise,
          unitsScaled: purchLine.unitsScaled,
          amountPaise: purchLine.amountPaise,
        },
      ],
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.voucher.clientDocNo, 'INV-778');
    assert.equal(saved.voucher.clientDocDate, '2026-12-14');
    assert.equal(saved.voucher.totalAmountPaise, 7496);
    assert.equal(saved.voucher.status, 'Non Verified');
  });
});

describe('Reference protection, draft guards & Phase 3A statement isolation', () => {
  const { accounts, products, vouchers, txVouchers } = cloneSampleData();

  it('protects accounts and products referenced by sample transactions while allowing unlinked deletions', () => {
    assert.equal(isAccountLinkedToTransactions('acc-kaveri-pack', txVouchers), true);
    assert.equal(
      deleteAccountRecord(accounts, vouchers, 'acc-kaveri-pack', txVouchers).ok,
      false,
    );

    assert.equal(isProductLinkedToTransactions('prod-10-kraft', txVouchers), true);
    assert.equal(deleteProductRecord(products, 'prod-10-kraft', txVouchers).ok, false);

    // Unreferenced new product & account can be created and deleted cleanly
    const newProd = saveProductRecord(products, {
      id: null,
      description: 'Disposable Crate Tag',
      printName: 'Tag',
      shortCode: '991',
      minimumRateText: '5.0',
      uom: 'DOZ',
      openingBalance: '0',
      isFavorite: false,
      customerIds: [],
    });
    assert.equal(newProd.ok, true);
    if (!newProd.ok) return;
    assert.equal(
      deleteProductRecord(newProd.records, newProd.record.id, txVouchers).ok,
      true,
    );

    const newAcc = saveAccountRecord(accounts, {
      id: null,
      name: 'Temp Session Party',
      nickName: '',
      phoneNumbers: [],
      gstNumber: '',
      group: 'Sundry Debtors',
      openingBalanceText: '0',
      openingSide: 'Dr',
    });
    assert.equal(newAcc.ok, true);
    if (!newAcc.ok) return;
    assert.equal(
      deleteAccountRecord(newAcc.records, vouchers, newAcc.record.id, txVouchers).ok,
      true,
    );
  });

  it('preserves dirty voucher on same-ID List re-pick and leaves Phase 3A statements isolated', () => {
    assert.equal(resolveListPickAction('tx-sale-101', 'tx-sale-101', true), 'keep-current-draft');
    assert.equal(resolveListPickAction('tx-sale-101', 'tx-sale-102', true), 'confirm-discard');
    assert.equal(
      resolveBackNavigationDecision({ hasOpenModal: true, isDirty: true }),
      'dismiss-modal',
    );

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
  });
});
