import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  INSUFFICIENT_STOCK_MESSAGE,
  computeInventoryRows,
  getAvailableBoxesForProductSize,
  makeInventoryKey,
  migrateOpeningStockKeys,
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
    assert.equal(inv1[0]?.availableBoxes, 10);
    assert.equal(inv1[1]?.packDim1, 36);
    assert.equal(inv1[1]?.availableBoxes, 5);

    // 2. Sales selector shows 10 before saving (even before Unit); sell 3 boxes, Unit 1, Rate ₹50 -> ₹150, stock becomes 7
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24'),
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
      dim2Text: '1',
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

    // 3. Purchase selector shows 7 for Packing Size 24, 5 for 36; purchase 2 more at 24 -> 9
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24'),
      7,
    );
    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '36'),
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
          dim2Text: '036',
          rateText: '40',
        }),
      ],
      narration: '',
    });
    assert.equal(purch2.ok, true);
    if (!purch2.ok) return;
    txVouchers = purch2.vouchers;

    assert.equal(
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24'),
      9,
    );
    assert.equal(
      computeInventoryRows(sample.products, txVouchers).find(
        (r) => r.packDim1 === 24,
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
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24'),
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
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24'),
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
      getAvailableBoxesForProductSize(txVouchers, kraft.id, '24'),
      1,
    );
  });

  it('handles incomplete dimensions, 4-digit sizes, renames, legacy unsized data, reloads, and failed writes', async () => {
    const sample = cloneSampleData();
    const kraft = sample.products.find((p) => p.description === '10 Ply Kraft Box Sheet');
    const customer = sample.accounts.find((a) => a.group === 'Sundry Debtors');
    const supplier = sample.accounts.find((a) => a.group === 'Sundry Creditors');
    assert.ok(kraft && customer && supplier);

    // Incomplete & invalid dimensions; stock visible immediately once Packing Size is entered (without Unit)
    assert.equal(parsePackingDimension(''), null);
    assert.equal(parsePackingDimension('0'), null);
    assert.equal(parsePackingDimension('24.5'), null);
    assert.equal(parsePackingDimension('024'), 24);
    assert.equal(parsePackingDimension('1250'), 1250);
    assert.equal(getAvailableBoxesForProductSize([], kraft.id, '24'), 0);
    assert.equal(getAvailableBoxesForProductSize([], kraft.id, ''), null);
    assert.equal(getAvailableBoxesForProductSize([], null, '24'), null);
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
      getAvailableBoxesForProductSize(reloaded.snapshot.txVouchers, kraft.id, '1200'),
      4,
    );
  });

  it('verifies Box/Bag x Unit x Rate pricing, shared Packing Size stock across differing Units, migration, and edit/delete reversal', () => {
    const sample = cloneSampleData();
    const prodA = sample.products[0];
    const customer = sample.accounts.find((a) => a.group === 'Sundry Debtors');
    const supplier = sample.accounts.find((a) => a.group === 'Sundry Creditors');
    assert.ok(prodA && customer && supplier);

    // 1. Purchase 3 bags of Product A, Packing Size 40, Unit 12, Rate 5 -> Amount = 180, stock = 3
    const pLine = makePackedLine({
      id: 'ex-p1',
      productId: prodA.id,
      productName: prodA.description,
      shortCode: prodA.shortCode,
      uom: prodA.uom,
      boxText: '3',
      dim1Text: '40',
      dim2Text: '12',
      rateText: '5',
    });
    assert.equal(pLine.amountPaise, 18000); // ₹180.00
    const purchRes = saveTransactionVoucher([], {
      id: null,
      kind: 'Purchase',
      date: '2026-12-10',
      party: supplier,
      clientDocNo: 'EX-1',
      clientDocDate: '2026-12-10',
      lines: [pLine],
      narration: '',
    });
    assert.equal(purchRes.ok, true);
    if (!purchRes.ok) return;
    let tx = purchRes.vouchers;

    // Stock visible immediately with only Product + Packing Size '40'
    assert.equal(getAvailableBoxesForProductSize(tx, prodA.id, '40'), 3);
    // Packing Size '50' has its own separate stock count (0)
    assert.equal(getAvailableBoxesForProductSize(tx, prodA.id, '50'), 0);

    // 2. Sell 2 bags of Product A, Packing Size 40, Unit 10, Rate 5 -> Amount = 100, stock falls 3 -> 1
    const sLine = makePackedLine({
      id: 'ex-s1',
      productId: prodA.id,
      productName: prodA.description,
      shortCode: prodA.shortCode,
      uom: prodA.uom,
      boxText: '2',
      dim1Text: '40',
      dim2Text: '10',
      rateText: '5',
    });
    assert.equal(sLine.amountPaise, 10000); // ₹100.00
    const saleRes = saveTransactionVoucher(tx, {
      id: null,
      kind: 'Sales',
      date: '2026-12-11',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [sLine],
      narration: '',
    });
    assert.equal(saleRes.ok, true);
    if (!saleRes.ok) return;
    tx = saleRes.vouchers;
    assert.equal(getAvailableBoxesForProductSize(tx, prodA.id, '40'), 1);

    // 3. Further sale of 2 bags must be blocked with "Insufficient stock available"
    const blocked = saveTransactionVoucher(tx, {
      id: null,
      kind: 'Sales',
      date: '2026-12-12',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        makePackedLine({
          id: 'ex-s2',
          productId: prodA.id,
          productName: prodA.description,
          shortCode: prodA.shortCode,
          uom: prodA.uom,
          boxText: '2',
          dim1Text: '40',
          dim2Text: '8',
          rateText: '5',
        }),
      ],
      narration: '',
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.error, INSUFFICIENT_STOCK_MESSAGE);
    }

    // 4. Delete the sale -> stock reverses cleanly from 1 back to 3
    const delSale = deleteTransactionVoucher(tx, saleRes.voucher.id, 'Sales');
    assert.equal(delSale.ok, true);
    if (!delSale.ok) return;
    tx = delSale.vouchers;
    assert.equal(getAvailableBoxesForProductSize(tx, prodA.id, '40'), 3);

    // 5. Legacy two-part opening stock migration combines entries sharing (productId, left-hand size)
    const migrated = migrateOpeningStockKeys({
      [`${prodA.id}::40x12`]: 500,
      [`${prodA.id}::40x10`]: 300,
      [`${prodA.id}::50x10`]: 200,
    });
    assert.equal(migrated[makeInventoryKey(prodA.id, 40)], 800);
    assert.equal(migrated[makeInventoryKey(prodA.id, 50)], 200);
  });
});
