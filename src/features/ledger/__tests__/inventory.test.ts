import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  INSUFFICIENT_STOCK_MESSAGE,
  computeInventoryRows,
  getAvailableBoxesForProductSize,
  parsePackingDimension,
} from '../inventory';
import { saveProductRecord } from '../masterData';
import {
  deleteTransactionVoucher,
  evaluatePackedLineItemDraft,
  saveTransactionVoucher,
} from '../salesPurchase';
import { cloneSampleData } from '../sampleData';
import {
  StorageBackend,
  cloneSnapshot,
  createDurableStore,
  createInMemoryStorageBackend,
} from '../storage';
import type { SalesPurchaseLineItem, SalesPurchaseVoucher } from '../types';

function makePackedLine(input: {
  id: string;
  productId: string;
  productName: string;
  shortCode: string;
  uom: string | null;
  boxText: string;
  dim1Text: string;
  dim2Text: string;
  rateText: string;
}): SalesPurchaseLineItem {
  const res = evaluatePackedLineItemDraft({
    productId: input.productId,
    boxText: input.boxText,
    dim1Text: input.dim1Text,
    dim2Text: input.dim2Text,
    rateText: input.rateText,
  });
  assert.equal(res.valid, true, res.error ?? 'Expected valid packed line');
  assert.ok(res.packDim1 !== null && res.packDim2 !== null);
  return {
    id: input.id,
    productId: input.productId,
    productName: input.productName,
    shortCode: input.shortCode,
    uom: input.uom,
    boxScaled: res.boxScaled,
    packDim1: res.packDim1,
    packDim2: res.packDim2,
    qtyScaled: res.qtyScaled,
    ratePaise: res.ratePaise,
    unitsScaled: res.unitsScaled,
    amountPaise: res.amountPaise,
  };
}

describe('Packing Size, Inventory, and Stock Enforcement', () => {
  it('runs the full 10 Ply Kraft Box Sheet disposable stock sequence', () => {
    const sample = cloneSampleData();
    const kraft = sample.products.find((p) => p.description === '10 Ply Kraft Box Sheet');
    const customer = sample.accounts.find((a) => a.group === 'Sundry Debtors');
    const supplier = sample.accounts.find((a) => a.group === 'Sundry Creditors');
    assert.ok(kraft && customer && supplier);

    let txVouchers: SalesPurchaseVoucher[] = [];

    // 1. Purchase 10 boxes at 24 x 36 and 5 boxes at 36 x 24
    const purch1 = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-12-01',
      party: supplier,
      clientDocNo: 'P-1',
      clientDocDate: '2026-12-01',
      lines: [
        makePackedLine({
          id: 'p1-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '10',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '40',
        }),
        makePackedLine({
          id: 'p1-l2',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '5',
          dim1Text: '36',
          dim2Text: '24',
          rateText: '45',
        }),
      ],
      narration: '',
    });
    assert.equal(purch1.ok, true);
    if (!purch1.ok) return;
    txVouchers = purch1.vouchers;

    const inv1 = computeInventoryRows(sample.products, txVouchers);
    assert.equal(inv1.length, 2);
    assert.equal(inv1[0]?.packDim1, 24);
    assert.equal(inv1[0]?.packDim2, 36);
    assert.equal(inv1[0]?.availableBoxes, 10);
    assert.equal(inv1[1]?.packDim1, 36);
    assert.equal(inv1[1]?.packDim2, 24);
    assert.equal(inv1[1]?.availableBoxes, 5);

    // 2. Sales selector shows 10 before saving; sell 3 boxes at ₹50 -> ₹150, stock becomes 7
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24', '36'),
      10,
    );
    const saleLine = makePackedLine({
      id: 's1-l1',
      productId: kraft.id,
      productName: kraft.description,
      shortCode: kraft.shortCode,
      uom: kraft.uom,
      boxText: '3',
      dim1Text: '24',
      dim2Text: '36',
      rateText: '50',
    });
    assert.equal(saleLine.qtyScaled, 1000);
    assert.equal(saleLine.amountPaise, 15000);

    const sale1 = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-12-02',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [saleLine],
      narration: '',
    });
    assert.equal(sale1.ok, true);
    if (!sale1.ok) return;
    txVouchers = sale1.vouchers;

    // 3. Purchase selector shows 7 for 24x36, 5 for 36x24; purchase 2 more at 24x36 -> 9
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24', '36'),
      7,
    );
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '36', '24'),
      5,
    );

    const purch2 = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-12-03',
      party: supplier,
      clientDocNo: 'P-2',
      clientDocDate: '2026-12-03',
      lines: [
        makePackedLine({
          id: 'p2-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '2',
          dim1Text: '024', // leading zero normalized to 24
          dim2Text: '036', // leading zero normalized to 36
          rateText: '40',
        }),
      ],
      narration: '',
    });
    assert.equal(purch2.ok, true);
    if (!purch2.ok) return;
    txVouchers = purch2.vouchers;

    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24', '36'),
      9,
    );
    assert.equal(
      computeInventoryRows(sample.products, txVouchers).find(
        (r) => r.packDim1 === 24 && r.packDim2 === 36,
      )?.availableBoxes,
      9,
    );

    // 4. With 9 available, try selling 10 across two lines of 5 -> blocked with exact message
    const blockedSale = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-12-04',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        makePackedLine({
          id: 's2-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '5',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
        makePackedLine({
          id: 's2-l2',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '5',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
      ],
      narration: '',
    });
    assert.equal(blockedSale.ok, false);
    if (blockedSale.ok) return;
    assert.equal(blockedSale.error, INSUFFICIENT_STOCK_MESSAGE);
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24', '36'),
      9,
    );

    // Reduce request to 9 and save -> stock reaches 0
    const exactSale = saveTransactionVoucher(txVouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-12-04',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        makePackedLine({
          id: 's2-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '4',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
        makePackedLine({
          id: 's2-l2',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '5',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
      ],
      narration: '',
    });
    assert.equal(exactSale.ok, true);
    if (!exactSale.ok) return;
    txVouchers = exactSale.vouchers;
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24', '36'),
      0,
    );

    // 5. Purchase deletion that would make stock negative is blocked
    const delPurch1 = deleteTransactionVoucher(txVouchers, purch1.voucher.id, 'Purchase');
    assert.equal(delPurch1.ok, false);
    if (delPurch1.ok) return;
    assert.equal(delPurch1.error, INSUFFICIENT_STOCK_MESSAGE);
    assert.equal(txVouchers.some((v) => v.id === purch1.voucher.id), true);

    // Editing an existing sale credits back its previous movement before checking replacement
    const editExactSale = saveTransactionVoucher(txVouchers, {
      id: exactSale.voucher.id,
      kind: 'Sales',
      date: '2026-12-04',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        makePackedLine({
          id: 's2-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '8',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
      ],
      narration: 'Edited down to 8',
    });
    assert.equal(editExactSale.ok, true);
    if (!editExactSale.ok) return;
    txVouchers = editExactSale.vouchers;
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24', '36'),
      1,
    );
  });

  it('handles incomplete dimensions, 4-digit sizes, renames, legacy unsized data, reloads, and failed writes', async () => {
    const sample = cloneSampleData();
    const kraft = sample.products.find((p) => p.description === '10 Ply Kraft Box Sheet');
    const customer = sample.accounts.find((a) => a.group === 'Sundry Debtors');
    const supplier = sample.accounts.find((a) => a.group === 'Sundry Creditors');
    assert.ok(kraft && customer && supplier);

    // Incomplete & invalid dimensions
    assert.equal(parsePackingDimension(''), null);
    assert.equal(parsePackingDimension('0'), null);
    assert.equal(parsePackingDimension('24.5'), null);
    assert.equal(parsePackingDimension('024'), 24);
    assert.equal(parsePackingDimension('1250'), 1250);
    assert.equal(getAvailableBoxesForProductSize([], kraft.id, '24', ''), null);
    assert.equal(getAvailableBoxesForProductSize([], null, '24', '36'), null);
    assert.equal(
      evaluatePackedLineItemDraft({
        productId: kraft.id,
        boxText: '2',
        dim1Text: '24',
        dim2Text: '',
        rateText: '50',
      }).valid,
      false,
    );

    // Four-digit dimensions + legacy unsized invoice
    const legacyVoucher: SalesPurchaseVoucher = {
      id: 'tx-legacy-1',
      kind: 'Sales',
      docNumber: 99,
      date: '2026-04-05',
      partyId: customer.id,
      partyName: customer.name,
      clientDocNo: '',
      clientDocDate: null,
      status: 'Verified',
      lines: [
        {
          id: 'legacy-line-1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxScaled: 200,
          qtyScaled: 3000,
          ratePaise: 1250,
          unitsScaled: 6000,
          amountPaise: 7500, // Historical 75.00 preserved
        },
      ],
      narration: 'Legacy unsized',
      totalUnitsScaled: 6000,
      totalAmountPaise: 7500,
    };

    const fourDigitPurchase = saveTransactionVoucher([legacyVoucher], {
      id: null,
      kind: 'Purchase',
      date: '2026-12-05',
      party: supplier,
      clientDocNo: '4D-1',
      clientDocDate: '2026-12-05',
      lines: [
        makePackedLine({
          id: '4d-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '4',
          dim1Text: '1200',
          dim2Text: '2400',
          rateText: '100',
        }),
      ],
      narration: '',
    });
    assert.equal(fourDigitPurchase.ok, true);
    if (!fourDigitPurchase.ok) return;

    // Legacy unsized line & product.openingBalance excluded from active inventory
    const inv = computeInventoryRows(sample.products, fourDigitPurchase.vouchers);
    assert.equal(inv.length, 1);
    assert.equal(inv[0]?.packDim1, 1200);
    assert.equal(inv[0]?.packDim2, 2400);
    assert.equal(inv[0]?.availableBoxes, 4);
    assert.equal(
      fourDigitPurchase.vouchers.find((v) => v.id === 'tx-legacy-1')?.totalAmountPaise,
      7500,
    );

    // Product rename preserves stock
    const renamed = saveProductRecord(sample.products, {
      id: kraft.id,
      description: '10 Ply Kraft Renamed',
      printName: kraft.printName,
      shortCode: kraft.shortCode,
      minimumRateText: '45.00',
      uom: kraft.uom,
      openingBalance: kraft.openingBalance,
      isFavorite: kraft.isFavorite,
      customerIds: kraft.customerIds,
    });
    assert.equal(renamed.ok, true);
    if (!renamed.ok) return;
    const invRenamed = computeInventoryRows(renamed.records, fourDigitPurchase.vouchers);
    assert.equal(invRenamed[0]?.productName, '10 Ply Kraft Renamed');
    assert.equal(invRenamed[0]?.availableBoxes, 4);

    // Reload & failed write preserve stock
    const rawMap: Record<string, string> = {};
    let failWrite = false;
    const backend: StorageBackend = {
      async getItem(key) {
        return rawMap[key] ?? null;
      },
      async setItem(key, value) {
        if (failWrite) throw new Error('Simulated disk error');
        rawMap[key] = value;
      },
    };
    const store1 = createDurableStore(backend);
    const init = await store1.loadOrSeed();
    assert.equal(init.ok, true);
    if (!init.ok) return;

    const snap = cloneSnapshot(init.snapshot);
    snap.txVouchers = fourDigitPurchase.vouchers;
    assert.equal((await store1.persistSnapshot(snap)).ok, true);

    // Failed write leaves stock intact
    failWrite = true;
    const snapFail = cloneSnapshot(snap);
    snapFail.txVouchers = [];
    const failed = await store1.persistSnapshot(snapFail);
    assert.equal(failed.ok, false);

    // Reopen fresh store -> 4 boxes at 1200 x 2400 still preserved
    failWrite = false;
    const reloaded = await createDurableStore(
      createInMemoryStorageBackend(rawMap),
    ).loadOrSeed();
    assert.equal(reloaded.ok, true);
    if (!reloaded.ok) return;
    assert.equal(
      getAvailableBoxesForProductSize(reloaded.snapshot.txVouchers, kraft.id, '1200', '2400'),
      4,
    );
  });
});
