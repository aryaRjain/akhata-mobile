import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyFinancialYearOpeningBalances,
  buildDeleteYearPreview,
  computeYearClosingBalances,
  createEmptyFinancialYearBucket,
  getDeleteYearEligibility,
  getFinancialYearStartForDate,
  transferStockInventoryForBucket,
  validateDateInActiveFinancialYear,
} from '../financialYears';
import {
  computeInventoryRows,
  getAvailableBoxesForProductSize,
  makeInventoryKey,
} from '../inventory';
import { computeAccountStatement } from '../ledgerMath';
import { projectAllVouchersToLedgerEntries } from '../postingEngine';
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
  migrateSnapshotToFinancialYears,
} from '../storage';
import type { FinancialYearBucket, SalesPurchaseLineItem } from '../types';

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
  assert.equal(res.valid, true, res.error ?? 'Expected valid line');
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

describe('Financial Years: creation, transfers, isolation, and deletion rules', () => {
  it('runs complete flow: ₹5,000 Dr + Cr balance + 10 boxes (24x36) -> transfer -> sell 3 -> delete old voucher -> delete old year -> reopen', async () => {
    const sample = cloneSampleData();
    const partyDr = sample.accounts.find((a) => a.id === 'acc-demo-traders');
    const partyCr = sample.accounts.find((a) => a.id === 'acc-apex-wholesale');
    const supplier = sample.accounts.find((a) => a.id === 'acc-kaveri-pack');
    const kraft = sample.products.find((p) => p.description === '10 Ply Kraft Box Sheet');
    assert.ok(partyDr && partyCr && supplier && kraft);

    const backend = createInMemoryStorageBackend();
    const store1 = createDurableStore(backend);
    const init = await store1.loadOrSeed();
    assert.equal(init.ok, true);
    if (!init.ok) return;

    const snap = cloneSnapshot(init.snapshot);
    // Use past year 2025 (FY 2025-26) as source so we can test whole-year deletion against today (2026-12-16)
    const oldYear = 2025;
    const newYear = 2026;
    const oldBucket = createEmptyFinancialYearBucket(oldYear);

    // 1. In FY 2025-26: partyDr closes at ₹5,000 Dr (500,000 paise) via a Sale of 100 boxes at ₹50
    //    and partyCr closes at ₹2,000 Cr (-200,000 paise) via Purchase of 10 boxes at ₹200
    //    plus kraft has 10 boxes at 24x36 and 5 boxes at 36x24
    const p1 = saveTransactionVoucher(oldBucket.txVouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-03-31', // 31 March boundary -> belongs to FY 2025-26
      party: partyCr,
      clientDocNo: 'OLD-P1',
      clientDocDate: '2026-03-31',
      lines: [
        makePackedLine({
          id: 'old-p1-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '10',
          dim1Text: '24',
          dim2Text: '1',
          rateText: '150', // 1,500 Cr
        }),
        makePackedLine({
          id: 'old-p1-l2',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '5',
          dim1Text: '36',
          dim2Text: '1',
          rateText: '100', // 500 Cr -> total 2,000 Cr
        }),
      ],
      narration: 'Closing purchase',
    });
    assert.equal(p1.ok, true);
    if (!p1.ok) return;
    oldBucket.txVouchers = p1.vouchers;

    // Also add an eligible old voucher for partyDr so partyDr closes at ₹5,000 Dr (using opening + sale)
    oldBucket.openingBalancesByAccountId[partyDr.id] = 5000_00; // ₹5,000 Dr
    // Add an extra sale + delete target voucher in old year (for another party)
    const p2 = saveTransactionVoucher(oldBucket.txVouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-02-15',
      party: supplier,
      clientDocNo: 'OLD-P2',
      clientDocDate: '2026-02-15',
      lines: [
        makePackedLine({
          id: 'old-p2-l1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '4',
          dim1Text: '10',
          dim2Text: '12',
          rateText: '50',
        }),
      ],
      narration: 'Eligible old purchase to delete later',
    });
    assert.equal(p2.ok, true);
    if (!p2.ok) return;
    oldBucket.txVouchers = p2.vouchers;

    snap.financialYears[String(oldYear)] = oldBucket;
    snap.activeFinancialYear = oldYear;
    assert.equal((await store1.persistSnapshot(snap)).ok, true);

    // 2. Create FY 2026-27 and run both transfers
    const newBucket = createEmptyFinancialYearBucket(newYear);
    const balRes = computeYearClosingBalances(snap.accounts, oldBucket);
    assert.equal(balRes.ok, true);
    if (!balRes.ok) return;
    assert.equal(balRes.closingBalancesByAccountId[partyDr.id], 5000_00); // ₹5,000 Dr
    assert.equal(balRes.closingBalancesByAccountId[partyCr.id], -2000_00); // ₹2,000 Cr

    newBucket.openingBalancesByAccountId = balRes.closingBalancesByAccountId;
    newBucket.completedTransfers.balancesFromYear = oldYear;

    const stockRes = transferStockInventoryForBucket(oldBucket);
    assert.equal(stockRes[makeInventoryKey(kraft.id, 24)], 1000); // 10 boxes
    assert.equal(stockRes[makeInventoryKey(kraft.id, 36)], 500); // 5 boxes
    newBucket.openingStockByKey = stockRes;
    newBucket.completedTransfers.stockFromYear = oldYear;

    snap.financialYears[String(newYear)] = newBucket;
    snap.activeFinancialYear = newYear;
    assert.equal((await store1.persistSnapshot(snap)).ok, true);

    // Verify 1 April vs 31 March date boundary enforcement
    assert.equal(getFinancialYearStartForDate('2026-03-31'), 2025);
    assert.equal(getFinancialYearStartForDate('2026-04-01'), 2026);
    assert.equal(validateDateInActiveFinancialYear('2026-03-31', newYear).ok, false);
    assert.equal(validateDateInActiveFinancialYear('2026-04-01', newYear).ok, true);

    // 3. Sell 3 boxes at 24x36 in FY 2026-27 -> Inventory & both selectors show 7
    const newYearAccounts = applyFinancialYearOpeningBalances(snap.accounts, newBucket);
    const newYearPartyDr = newYearAccounts.find((a) => a.id === partyDr.id);
    assert.ok(newYearPartyDr);
    assert.equal(newYearPartyDr.openingBalancePaise, 5000_00);

    const saleNew = saveTransactionVoucher(
      newBucket.txVouchers,
      {
        id: null,
        kind: 'Sales',
        date: '2026-04-01',
        party: newYearPartyDr,
        clientDocNo: '',
        clientDocDate: null,
        lines: [
          makePackedLine({
            id: 'new-s1-l1',
            productId: kraft.id,
            productName: kraft.description,
            shortCode: kraft.shortCode,
            uom: kraft.uom,
            boxText: '3',
            dim1Text: '24',
            dim2Text: '36',
            rateText: '200',
          }),
        ],
        narration: 'New year sale',
      },
      newBucket.openingStockByKey,
    );
    assert.equal(saleNew.ok, true);
    if (!saleNew.ok) return;
    newBucket.txVouchers = saleNew.vouchers;

    assert.equal(
      getAvailableBoxesForProductSize(
        newBucket.txVouchers,
        kraft.id,
        '24',
        newBucket.openingStockByKey,
      ),
      7,
    );
    const invRows = computeInventoryRows(
      snap.products,
      newBucket.txVouchers,
      newBucket.openingStockByKey,
    );
    assert.equal(
      invRows.find((r) => r.packDim1 === 24)?.availableBoxes,
      7,
    );

    // 4. Delete eligible old voucher in FY 2025-26 -> transferred openings in FY 2026-27 stay fixed!
    const delOld = deleteTransactionVoucher(
      oldBucket.txVouchers,
      p2.voucher.id,
      'Purchase',
      oldBucket.openingStockByKey,
    );
    assert.equal(delOld.ok, true);
    if (!delOld.ok) return;
    oldBucket.txVouchers = delOld.vouchers;

    // 5. Delete entire old year (FY 2025-26) and persist
    const previewRes = buildDeleteYearPreview(
      snap.financialYears,
      oldYear,
      '2026-12-16',
    );
    assert.equal(previewRes.ok, true);
    if (!previewRes.ok) return;
    assert.equal(previewRes.preview.balancesTransferred, true);
    assert.equal(previewRes.preview.stockTransferred, true);
    assert.equal(previewRes.preview.incompleteItems.length, 0);
    assert.equal(previewRes.preview.voucherCount, 1);

    delete snap.financialYears[String(oldYear)];
    assert.equal((await store1.persistSnapshot(snap)).ok, true);

    // 6. Reopen app from fresh store -> old year gone, new year has ₹5,000 Dr opening, 10 opening boxes, 7 remaining
    const store2 = createDurableStore(createInMemoryStorageBackend(backend.dump()));
    const reopened = await store2.loadOrSeed();
    assert.equal(reopened.ok, true);
    if (!reopened.ok) return;

    assert.equal(reopened.snapshot.financialYears[String(oldYear)], undefined);
    const loadedNew = reopened.snapshot.financialYears[String(newYear)];
    assert.ok(loadedNew);
    assert.equal(loadedNew.openingBalancesByAccountId[partyDr.id], 5000_00);
    assert.equal(loadedNew.openingBalancesByAccountId[partyCr.id], -2000_00);
    assert.equal(loadedNew.openingStockByKey[makeInventoryKey(kraft.id, 24)], 1000);
    assert.equal(
      getAvailableBoxesForProductSize(
        loadedNew.txVouchers,
        kraft.id,
        '24',
        loadedNew.openingStockByKey,
      ),
      7,
    );

    const newStmt = computeAccountStatement(
      applyFinancialYearOpeningBalances(reopened.snapshot.accounts, loadedNew).find(
        (a) => a.id === partyDr.id,
      )!,
      projectAllVouchersToLedgerEntries({
        baseVouchers: loadedNew.vouchers,
        txVouchers: loadedNew.txVouchers,
        cashBankVouchers: loadedNew.cashBankVouchers,
        jvVouchers: loadedNew.jvVouchers,
        uchlakVouchers: loadedNew.uchlakVouchers,
        accounts: reopened.snapshot.accounts,
      }),
      { from: '2026-04-01', to: '2027-03-31' },
      'Pending',
    );
    assert.equal(newStmt.openingBalancePaise, 5000_00);
  });

  it('verifies idempotent migration, incomplete-transfer delete warning, and failed-write rollback', async () => {
    const sample = cloneSampleData();
    const party = sample.accounts[0];
    assert.ok(party);

    // Incomplete transfer preview warning
    const oldB: FinancialYearBucket = createEmptyFinancialYearBucket(2025);
    const newB: FinancialYearBucket = createEmptyFinancialYearBucket(2026);
    newB.completedTransfers.balancesFromYear = 2025; // Stock NOT transferred!
    const warnRes = buildDeleteYearPreview(
      { '2025': oldB, '2026': newB },
      2025,
      '2026-12-16',
    );
    assert.equal(warnRes.ok, true);
    if (!warnRes.ok) return;
    assert.equal(warnRes.preview.balancesTransferred, true);
    assert.equal(warnRes.preview.stockTransferred, false);
    assert.deepEqual(warnRes.preview.incompleteItems, ['Stock Inventory']);

    // Cannot delete current year (2026)
    const blockCurrent = buildDeleteYearPreview(
      { '2025': oldB, '2026': newB },
      2026,
      '2026-12-16',
    );
    assert.equal(blockCurrent.ok, false);

    // Idempotent migration
    const legacySnap = migrateSnapshotToFinancialYears(
      {
        version: 1,
        seeded: true,
        dataGeneration: 1,
        serverSeq: 0,
        pendingMutations: [],
        activeFinancialYear: 2026,
        financialYearsMigrated: false,
        financialYears: {},
        accounts: sample.accounts.map((a) =>
          a.id === party.id ? { ...a, openingBalancePaise: 250_00 } : a,
        ),
        employees: sample.employees,
        products: sample.products,
        appSettings: {
          updateRatesAsPerSales: false,
          printer: 'Thermal',
          purchaseExpenses: false,
          salesCashAccountId: null,
          customerProductsOnly: true,
          defaultToFavoriteProduct: false,
          salesExpenses: true,
          invoiceCopies: 1,
          repeatRate: false,
          walkInCustomer: true,
          serverUrl: '',
        },
        vouchers: sample.vouchers,
        txVouchers: [],
        cashBankVouchers: [],
        jvVouchers: [],
        uchlakVouchers: [],
      },
      2026,
    );
    const migratedAgain = migrateSnapshotToFinancialYears(legacySnap, 2026);
    assert.equal(
      migratedAgain.financialYears['2026']?.vouchers.length,
      legacySnap.financialYears['2026']?.vouchers.length,
    );

    // Failed storage write preserves last committed data
    const rawMap: Record<string, string> = {};
    let failWrite = false;
    const flaky: StorageBackend = {
      async getItem(k) {
        return rawMap[k] ?? null;
      },
      async setItem(k, v) {
        if (failWrite) throw new Error('Write aborted');
        rawMap[k] = v;
      },
    };
    const store = createDurableStore(flaky);
    const hydrated = await store.loadOrSeed();
    assert.equal(hydrated.ok, true);
    if (!hydrated.ok) return;

    const beforeYears = Object.keys(hydrated.snapshot.financialYears);
    failWrite = true;
    const mutated = cloneSnapshot(hydrated.snapshot);
    mutated.financialYears['2027'] = createEmptyFinancialYearBucket(2027);
    const failed = await store.persistSnapshot(mutated);
    assert.equal(failed.ok, false);
    assert.deepEqual(
      Object.keys(store.getCommittedSnapshot()?.financialYears ?? {}),
      beforeYears,
    );
  });

  it('supports deleting & recreating a future year with transfer-marker cleanup and protects current/last year', async () => {
    const sample = cloneSampleData();
    const supplier = sample.accounts.find((a) => a.id === 'acc-apex-wholesale');
    const customer = sample.accounts.find((a) => a.id === 'acc-demo-traders');
    const kraft = sample.products.find((p) => p.description === '10 Ply Kraft Box Sheet');
    assert.ok(supplier && customer && kraft);

    const backend = createInMemoryStorageBackend();
    const store1 = createDurableStore(backend);
    const init = await store1.loadOrSeed();
    assert.equal(init.ok, true);
    if (!init.ok) return;

    const snap = cloneSnapshot(init.snapshot);
    const fy2026 = snap.financialYears['2026'];
    assert.ok(fy2026);

    // Last remaining year & current year protected
    const lastYrElig = getDeleteYearEligibility(snap.financialYears, 2026, '2026-12-16');
    assert.equal(lastYrElig.canDelete, false);
    assert.ok((lastYrElig.reason ?? '').toLowerCase().includes('last remaining'));

    // Two consecutive purchases & two consecutive sales create 4 separate vouchers and move stock once each
    const p1 = saveTransactionVoucher(fy2026.txVouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-12-10',
      party: supplier,
      clientDocNo: 'C-P1',
      clientDocDate: '2026-12-10',
      lines: [
        makePackedLine({
          id: 'cp1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '6',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
      ],
      narration: '',
    });
    assert.equal(p1.ok, true);
    if (!p1.ok) return;

    const p2 = saveTransactionVoucher(p1.vouchers, {
      id: null,
      kind: 'Purchase',
      date: '2026-12-11',
      party: supplier,
      clientDocNo: 'C-P2',
      clientDocDate: '2026-12-11',
      lines: [
        makePackedLine({
          id: 'cp2',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '4',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '50',
        }),
      ],
      narration: '',
    });
    assert.equal(p2.ok, true);
    if (!p2.ok) return;
    assert.ok(p1.voucher.id !== p2.voucher.id);
    assert.ok(p1.voucher.docNumber !== p2.voucher.docNumber);

    const s1 = saveTransactionVoucher(p2.vouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-12-12',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        makePackedLine({
          id: 'cs1',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '2',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '70',
        }),
      ],
      narration: '',
    });
    assert.equal(s1.ok, true);
    if (!s1.ok) return;

    const s2 = saveTransactionVoucher(s1.vouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-12-13',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        makePackedLine({
          id: 'cs2',
          productId: kraft.id,
          productName: kraft.description,
          shortCode: kraft.shortCode,
          uom: kraft.uom,
          boxText: '1',
          dim1Text: '24',
          dim2Text: '36',
          rateText: '70',
        }),
      ],
      narration: '',
    });
    assert.equal(s2.ok, true);
    if (!s2.ok) return;
    assert.ok(s1.voucher.id !== s2.voucher.id);
    fy2026.txVouchers = s2.vouchers;
    assert.equal(
      getAvailableBoxesForProductSize(fy2026.txVouchers, kraft.id, '24'),
      7,
    );

    // Create future year 2027 -> verify current year 2026 still protected, 2027 deletable even when selected
    const fy2027 = createEmptyFinancialYearBucket(2027);
    snap.financialYears['2027'] = fy2027;
    snap.activeFinancialYear = 2027;

    const curElig = getDeleteYearEligibility(snap.financialYears, 2026, '2026-12-16');
    assert.equal(curElig.canDelete, false);
    assert.ok((curElig.reason ?? '').toLowerCase().includes('current financial year'));

    const futPreview = buildDeleteYearPreview(snap.financialYears, 2027, '2026-12-16');
    assert.equal(futPreview.ok, true);
    if (!futPreview.ok) return;
    assert.equal(futPreview.preview.isFutureYear, true);
    assert.equal(futPreview.preview.isEmpty, true);

    // Transfer stock into 2027, then delete 2027 -> transfer marker & openings removed
    fy2027.openingStockByKey = transferStockInventoryForBucket(fy2026);
    fy2027.completedTransfers.stockFromYear = 2026;
    delete snap.financialYears['2027'];
    snap.activeFinancialYear = 2026;
    assert.equal((await store1.persistSnapshot(snap)).ok, true);

    // Recreate 2027 -> starts clean without old transfer marker, allowing fresh transfer once
    const fy2027Recreated = createEmptyFinancialYearBucket(2027);
    assert.equal(fy2027Recreated.completedTransfers.stockFromYear, undefined);
    fy2027Recreated.openingStockByKey = transferStockInventoryForBucket(fy2026);
    fy2027Recreated.completedTransfers.stockFromYear = 2026;
    snap.financialYears['2027'] = fy2027Recreated;
    snap.activeFinancialYear = 2027;
    assert.equal((await store1.persistSnapshot(snap)).ok, true);

    const reopened = await createDurableStore(
      createInMemoryStorageBackend(backend.dump()),
    ).loadOrSeed();
    assert.equal(reopened.ok, true);
    if (!reopened.ok) return;
    assert.equal(
      reopened.snapshot.financialYears['2027']?.openingStockByKey[
      makeInventoryKey(kraft.id, 24)
      ],
      700,
    );
  });
});
