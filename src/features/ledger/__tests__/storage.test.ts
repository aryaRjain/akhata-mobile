import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  saveAccountRecord,
} from '../masterData';
import {
  deleteTransactionVoucher,
  saveTransactionVoucher,
} from '../salesPurchase';
import {
  DEFAULT_APP_SETTINGS,
  settingsStateToDraft,
  validateAndBuildSettings,
} from '../settingsAndPassword';
import {
  AKHATA_STORAGE_KEY,
  AKHATA_STORAGE_VERSION,
  PersistedAkhataSnapshotV1,
  StorageBackend,
  cloneSnapshot,
  createDurableStore,
  createInMemoryStorageBackend,
} from '../storage';

describe('Durable local storage (createDurableStore)', () => {
  it('seeds fictional data only on first use and stamps version 1', async () => {
    const backend = createInMemoryStorageBackend();
    const store = createDurableStore(backend);

    const firstLoad = await store.loadOrSeed();
    assert.equal(firstLoad.ok, true);
    if (!firstLoad.ok) return;

    assert.equal(firstLoad.source, 'seeded');
    assert.equal(firstLoad.snapshot.version, AKHATA_STORAGE_VERSION);
    assert.ok(firstLoad.snapshot.accounts.length > 0);
    assert.ok(firstLoad.snapshot.accounts.every((a) => a.openingBalancePaise === 0));
    assert.ok(firstLoad.snapshot.employees.length > 0);
    assert.ok(firstLoad.snapshot.products.length > 0);
    assert.deepEqual(firstLoad.snapshot.vouchers, []);
    assert.deepEqual(firstLoad.snapshot.txVouchers, []);
    assert.deepEqual(firstLoad.snapshot.cashBankVouchers, []);
    assert.deepEqual(firstLoad.snapshot.jvVouchers, []);
    assert.deepEqual(firstLoad.snapshot.uchlakVouchers, []);

    const raw = backend.dump()[AKHATA_STORAGE_KEY];
    assert.ok(raw);
    const parsed = JSON.parse(raw) as PersistedAkhataSnapshotV1;
    assert.equal(parsed.version, 1);
  });

  it('persists a new account, linked voucher, and changed setting across store disposal and reopen', async () => {
    const backend = createInMemoryStorageBackend();
    const store1 = createDurableStore(backend);
    const hydrated = await store1.loadOrSeed();
    assert.equal(hydrated.ok, true);
    if (!hydrated.ok) return;

    const draftSnap = cloneSnapshot(hydrated.snapshot);

    // 1. Save a new account
    const accResult = saveAccountRecord(draftSnap.accounts, {
      id: null,
      name: 'Durable Traders Pvt Ltd',
      nickName: 'DURABLE',
      phoneNumbers: ['9876543210'],
      gstNumber: '24AAAAA0000A1Z5',
      group: 'Sundry Debtors',
      openingBalanceText: '500.00',
      openingSide: 'Dr',
      isFavorite: true,
    });
    assert.equal(accResult.ok, true);
    if (!accResult.ok) return;
    draftSnap.accounts = accResult.records;

    // 2. Save a Sales voucher linked to the new account with integer paise
    const product = draftSnap.products[0];
    assert.ok(product);
    const txResult = saveTransactionVoucher(draftSnap.txVouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-04-10',
      party: accResult.record,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        {
          id: 'line-durable-1',
          productId: product.id,
          productName: product.description,
          shortCode: product.shortCode,
          uom: product.uom,
          boxScaled: 200, // 2.00
          qtyScaled: 3000, // 3.000
          ratePaise: 1250, // 12.50 -> 2 * 3 * 12.50 = 75.00 = 7500 paise
          unitsScaled: 6000, // 6.000
          amountPaise: 7500,
        },
      ],
      narration: 'Linked durable sale',
    });
    assert.equal(txResult.ok, true);
    if (!txResult.ok) return;
    draftSnap.txVouchers = txResult.vouchers;

    // 3. Change a setting
    const settingsDraft = settingsStateToDraft(DEFAULT_APP_SETTINGS);
    settingsDraft.salesExpenses = false;
    settingsDraft.invoiceCopiesText = '3';
    const settingsRes = validateAndBuildSettings(settingsDraft);
    assert.equal(settingsRes.ok, true);
    if (!settingsRes.ok) return;
    draftSnap.appSettings = settingsRes.settings;

    const persistRes = await store1.persistSnapshot(draftSnap);
    assert.equal(persistRes.ok, true);

    // Dispose store1 and reopen a brand-new store instance against the same persisted backend
    const reopenedBackend = createInMemoryStorageBackend(backend.dump());
    const store2 = createDurableStore(reopenedBackend);
    const reloaded = await store2.loadOrSeed();
    assert.equal(reloaded.ok, true);
    if (!reloaded.ok) return;

    assert.equal(reloaded.source, 'loaded');
    const foundAcc = reloaded.snapshot.accounts.find((a) => a.id === accResult.record.id);
    assert.ok(foundAcc);
    assert.equal(foundAcc.name, 'Durable Traders Pvt Ltd');
    assert.equal(foundAcc.openingBalancePaise, 50000);

    const foundTx = reloaded.snapshot.txVouchers.find((v) => v.id === txResult.voucher.id);
    assert.ok(foundTx);
    assert.equal(foundTx.partyId, accResult.record.id);
    assert.equal(foundTx.docNumber, txResult.voucher.docNumber);
    assert.equal(foundTx.date, '2026-04-10');
    assert.equal(foundTx.status, 'Non Verified');
    assert.equal(foundTx.totalAmountPaise, 7500);

    assert.equal(reloaded.snapshot.appSettings.salesExpenses, false);
    assert.equal(reloaded.snapshot.appSettings.invoiceCopies, 3);
  });

  it('persists edits, deletions, and deliberately emptied collections without re-seeding', async () => {
    const backend = createInMemoryStorageBackend();
    const store1 = createDurableStore(backend);
    const initial = await store1.loadOrSeed();
    assert.equal(initial.ok, true);
    if (!initial.ok) return;

    const snap = cloneSnapshot(initial.snapshot);

    // Edit an account
    const targetAcc = snap.accounts[0];
    assert.ok(targetAcc);
    const editRes = saveAccountRecord(snap.accounts, {
      id: targetAcc.id,
      name: `${targetAcc.name} (Edited)`,
      nickName: targetAcc.nickName,
      phoneNumbers: targetAcc.phoneNumbers,
      gstNumber: targetAcc.gstNumber,
      group: targetAcc.group,
      openingBalanceText: '0.00',
      openingSide: targetAcc.openingBalancePaise < 0 ? 'Cr' : 'Dr',
      isFavorite: targetAcc.isFavorite,
    });
    assert.equal(editRes.ok, true);
    if (!editRes.ok) return;
    snap.accounts = editRes.records;

    // Create and then delete a sales voucher
    const prod = snap.products[0];
    assert.ok(prod);
    const createdTx = saveTransactionVoucher(snap.txVouchers, {
      id: null,
      kind: 'Sales',
      date: '2026-04-12',
      party: targetAcc,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        {
          id: 'line-del-1',
          productId: prod.id,
          productName: prod.description,
          shortCode: prod.shortCode,
          uom: prod.uom,
          boxScaled: 100,
          qtyScaled: 1000,
          ratePaise: 1000,
          unitsScaled: 1000,
          amountPaise: 1000,
        },
      ],
      narration: '',
    });
    assert.equal(createdTx.ok, true);
    if (!createdTx.ok) return;

    const delTxRes = deleteTransactionVoucher(
      createdTx.vouchers,
      createdTx.voucher.id,
      createdTx.voucher.kind,
    );
    assert.equal(delTxRes.ok, true);
    if (!delTxRes.ok) return;
    snap.txVouchers = delTxRes.vouchers;

    // Deliberately empty employees collection
    snap.employees = [];

    const saveRes = await store1.persistSnapshot(snap);
    assert.equal(saveRes.ok, true);

    // Reopen fresh store
    const store2 = createDurableStore(createInMemoryStorageBackend(backend.dump()));
    const reopened = await store2.loadOrSeed();
    assert.equal(reopened.ok, true);
    if (!reopened.ok) return;

    assert.equal(reopened.source, 'loaded');
    const editedAcc = reopened.snapshot.accounts.find((a) => a.id === targetAcc.id);
    assert.equal(editedAcc?.name, `${targetAcc.name} (Edited)`);
    assert.equal(
      reopened.snapshot.txVouchers.some((v) => v.id === createdTx.voucher.id),
      false,
    );
    // Deliberately emptied collection must stay empty after restart
    assert.deepEqual(reopened.snapshot.employees, []);
  });

  it('serializes rapid consecutive saves so the newest successful edit wins', async () => {
    const storeMap: Record<string, string> = {};
    let writeCount = 0;
    const delayedBackend: StorageBackend = {
      async getItem(key: string) {
        return storeMap[key] ?? null;
      },
      async setItem(key: string, value: string) {
        writeCount += 1;
        const currentWrite = writeCount;
        // Delay first write longer than second write if unserialized, testing queue order
        await new Promise((resolve) => setTimeout(resolve, currentWrite === 1 ? 30 : 5));
        storeMap[key] = value;
      },
    };

    const store = createDurableStore(delayedBackend);
    const initial = await store.loadOrSeed();
    assert.equal(initial.ok, true);
    if (!initial.ok) return;

    const snap1 = cloneSnapshot(initial.snapshot);
    snap1.appSettings.invoiceCopies = 2;

    const snap2 = cloneSnapshot(initial.snapshot);
    snap2.appSettings.invoiceCopies = 9;

    const p1 = store.persistSnapshot(snap1);
    const p2 = store.persistSnapshot(snap2);
    const [r1, r2] = await Promise.all([p1, p2]);

    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);

    const reopened = await createDurableStore(
      createInMemoryStorageBackend(storeMap),
    ).loadOrSeed();
    assert.equal(reopened.ok, true);
    if (!reopened.ok) return;
    assert.equal(reopened.snapshot.appSettings.invoiceCopies, 9);
  });

  it('preserves previous data on failed write and reports corrupt/unsupported payloads without overwriting', async () => {
    const rawMap: Record<string, string> = {};
    let failNextWrite = false;
    const flakyBackend: StorageBackend = {
      async getItem(key: string) {
        return rawMap[key] ?? null;
      },
      async setItem(key: string, value: string) {
        if (failNextWrite) {
          throw new Error('Disk full');
        }
        rawMap[key] = value;
      },
    };

    const store = createDurableStore(flakyBackend);
    const loaded = await store.loadOrSeed();
    assert.equal(loaded.ok, true);
    if (!loaded.ok) return;

    const originalCopies = loaded.snapshot.appSettings.invoiceCopies;
    const mutated = cloneSnapshot(loaded.snapshot);
    mutated.appSettings.invoiceCopies = 7;

    failNextWrite = true;
    const failedWrite = await store.persistSnapshot(mutated);
    assert.equal(failedWrite.ok, false);
    if (failedWrite.ok) return;

    assert.ok(failedWrite.error.includes('Disk full'));
    assert.equal(failedWrite.previousSnapshot.appSettings.invoiceCopies, originalCopies);
    assert.equal(store.getCommittedSnapshot()?.appSettings.invoiceCopies, originalCopies);

    // Corrupt JSON on load must fail cleanly without overwriting rawMap
    const corruptRaw = '{bad-json';
    rawMap[AKHATA_STORAGE_KEY] = corruptRaw;
    const corruptLoad = await createDurableStore(flakyBackend).loadOrSeed();
    assert.equal(corruptLoad.ok, false);
    if (corruptLoad.ok) return;
    assert.equal(rawMap[AKHATA_STORAGE_KEY], corruptRaw);
    assert.ok(corruptLoad.fallbackSnapshot.accounts.length > 0);
  });
});
