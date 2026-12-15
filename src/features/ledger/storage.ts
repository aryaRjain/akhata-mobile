import { cloneSampleData } from './sampleData';
import { DEFAULT_APP_SETTINGS, type AppSettingsState } from './settingsAndPassword';
import type {
  AccountRecord,
  CashBankVoucher,
  EmployeeRecord,
  JvVoucher,
  ProductRecord,
  SalesPurchaseVoucher,
  UchlakVoucher,
  VoucherEntry,
} from './types';

export const AKHATA_STORAGE_KEY = 'akhata.preview.store.v1';
export const AKHATA_STORAGE_VERSION = 1 as const;

export interface StorageBackend {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface PersistedAkhataSnapshotV1 {
  version: typeof AKHATA_STORAGE_VERSION;
  seeded: true;
  accounts: AccountRecord[];
  employees: EmployeeRecord[];
  products: ProductRecord[];
  appSettings: AppSettingsState;
  vouchers: VoucherEntry[];
  txVouchers: SalesPurchaseVoucher[];
  cashBankVouchers: CashBankVoucher[];
  jvVouchers: JvVoucher[];
  uchlakVouchers: UchlakVoucher[];
}

export type HydrateStoreResult =
  | {
      ok: true;
      source: 'seeded' | 'loaded';
      snapshot: PersistedAkhataSnapshotV1;
    }
  | {
      ok: false;
      error: string;
      fallbackSnapshot: PersistedAkhataSnapshotV1;
    };

export type PersistStoreResult =
  | { ok: true; snapshot: PersistedAkhataSnapshotV1 }
  | { ok: false; error: string; previousSnapshot: PersistedAkhataSnapshotV1 };

export function createSeededSnapshot(): PersistedAkhataSnapshotV1 {
  const sample = cloneSampleData();
  return {
    version: AKHATA_STORAGE_VERSION,
    seeded: true,
    accounts: sample.accounts,
    employees: sample.employees,
    products: sample.products,
    appSettings: { ...DEFAULT_APP_SETTINGS },
    vouchers: sample.vouchers,
    txVouchers: sample.txVouchers,
    cashBankVouchers: sample.cashBankVouchers,
    jvVouchers: sample.jvVouchers,
    uchlakVouchers: sample.uchlakVouchers,
  };
}

export function cloneSnapshot(
  snapshot: PersistedAkhataSnapshotV1,
): PersistedAkhataSnapshotV1 {
  return {
    version: AKHATA_STORAGE_VERSION,
    seeded: true,
    accounts: snapshot.accounts.map((a) => ({
      ...a,
      phoneNumbers: [...a.phoneNumbers],
    })),
    employees: snapshot.employees.map((e) => ({
      ...e,
      rights: [...e.rights],
    })),
    products: snapshot.products.map((p) => ({
      ...p,
      customerIds: [...p.customerIds],
    })),
    appSettings: { ...DEFAULT_APP_SETTINGS, ...snapshot.appSettings },
    vouchers: snapshot.vouchers.map((v) => ({ ...v })),
    txVouchers: snapshot.txVouchers.map((tv) => ({
      ...tv,
      lines: tv.lines.map((l) => ({ ...l })),
    })),
    cashBankVouchers: snapshot.cashBankVouchers.map((cb) => ({
      ...cb,
      lines: cb.lines.map((l) => ({ ...l })),
    })),
    jvVouchers: snapshot.jvVouchers.map((jv) => ({
      ...jv,
      lines: jv.lines.map((l) => ({ ...l })),
    })),
    uchlakVouchers: snapshot.uchlakVouchers.map((u) => ({
      ...u,
      jamaLines: u.jamaLines.map((l) => ({ ...l })),
      udharLines: u.udharLines.map((l) => ({ ...l })),
    })),
  };
}

function isValidPersistedSnapshot(raw: unknown): raw is PersistedAkhataSnapshotV1 {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== AKHATA_STORAGE_VERSION || obj.seeded !== true) return false;
  if (
    !Array.isArray(obj.accounts) ||
    !Array.isArray(obj.employees) ||
    !Array.isArray(obj.products) ||
    !Array.isArray(obj.vouchers) ||
    !Array.isArray(obj.txVouchers) ||
    !Array.isArray(obj.cashBankVouchers) ||
    !Array.isArray(obj.jvVouchers) ||
    !Array.isArray(obj.uchlakVouchers)
  ) {
    return false;
  }
  if (!obj.appSettings || typeof obj.appSettings !== 'object') return false;
  return true;
}

/**
 * Durable serialized storage controller:
 * - Loads saved data before allowing writes or seeding defaults.
 * - Seeds sample fixtures only on first use (when storage key is null).
 * - Preserves deliberately emptied collections ([]) across restarts.
 * - Serializes concurrent writes so rapid consecutive saves always end with the newest edit.
 * - Preserves the last committed snapshot if a read or write fails.
 */
export function createDurableStore(
  backend: StorageBackend,
  storageKey: string = AKHATA_STORAGE_KEY,
) {
  let committedSnapshot: PersistedAkhataSnapshotV1 | null = null;
  let writeChain: Promise<void> = Promise.resolve();

  const loadOrSeed = async (): Promise<HydrateStoreResult> => {
    try {
      const raw = await backend.getItem(storageKey);
      if (raw === null) {
        const seeded = createSeededSnapshot();
        await backend.setItem(storageKey, JSON.stringify(seeded));
        committedSnapshot = cloneSnapshot(seeded);
        return {
          ok: true,
          source: 'seeded',
          snapshot: cloneSnapshot(seeded),
        };
      }

      const parsed: unknown = JSON.parse(raw);
      if (!isValidPersistedSnapshot(parsed)) {
        const fallback = createSeededSnapshot();
        committedSnapshot = cloneSnapshot(fallback);
        return {
          ok: false,
          error:
            'Saved preview data has an unsupported version or invalid format. Using sample data without overwriting storage.',
          fallbackSnapshot: fallback,
        };
      }

      const loaded = cloneSnapshot(parsed);
      committedSnapshot = cloneSnapshot(loaded);
      return {
        ok: true,
        source: 'loaded',
        snapshot: loaded,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown storage read error';
      const fallback = committedSnapshot
        ? cloneSnapshot(committedSnapshot)
        : createSeededSnapshot();
      committedSnapshot = cloneSnapshot(fallback);
      return {
        ok: false,
        error: `Could not load saved data (${message}). Showing fallback data without overwriting storage.`,
        fallbackSnapshot: fallback,
      };
    }
  };

  const persistSnapshot = (
    nextSnapshot: PersistedAkhataSnapshotV1,
  ): Promise<PersistStoreResult> => {
    const candidate = cloneSnapshot(nextSnapshot);
    const runWrite = async (): Promise<PersistStoreResult> => {
      try {
        await backend.setItem(storageKey, JSON.stringify(candidate));
        committedSnapshot = cloneSnapshot(candidate);
        return { ok: true, snapshot: cloneSnapshot(candidate) };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown storage write error';
        const prev = committedSnapshot
          ? cloneSnapshot(committedSnapshot)
          : createSeededSnapshot();
        return {
          ok: false,
          error: `Could not save changes to local storage (${message}). Previous saved data was preserved.`,
          previousSnapshot: prev,
        };
      }
    };

    const resultPromise = writeChain.then(runWrite, runWrite);
    writeChain = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  };

  const getCommittedSnapshot = (): PersistedAkhataSnapshotV1 | null =>
    committedSnapshot ? cloneSnapshot(committedSnapshot) : null;

  return {
    loadOrSeed,
    persistSnapshot,
    getCommittedSnapshot,
  };
}

export function createInMemoryStorageBackend(
  initialMap: Record<string, string> = {},
): StorageBackend & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initialMap));
  return {
    async getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    async setItem(key: string, value: string) {
      map.set(key, value);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}
