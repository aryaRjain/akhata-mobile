import {
  cloneFinancialYearBucket,
  createEmptyFinancialYearBucket,
  getFinancialYearStartForDate,
} from './financialYears';
import { getLocalTodayCalendarDay } from './ledgerMath';
import { migrateOpeningStockKeys } from './inventory';
import { cloneSampleData } from './sampleData';
import { DEFAULT_APP_SETTINGS, type AppSettingsState } from './settingsAndPassword';
import type {
  AccountRecord,
  CashBankVoucher,
  EmployeeRecord,
  FinancialYearBucket,
  JvVoucher,
  PendingSyncMutation,
  ProductRecord,
  SalesPurchaseVoucher,
  UchlakVoucher,
  VoucherEntry,
} from './types';

export const AKHATA_STORAGE_KEY = 'akhata.preview.store.v2';
export const AKHATA_STORAGE_VERSION = 1 as const;

export interface StorageBackend {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface PersistedAkhataSnapshotV1 {
  version: typeof AKHATA_STORAGE_VERSION;
  seeded: true;
  dataGeneration: number;
  serverSeq: number;
  pendingMutations: PendingSyncMutation[];
  activeFinancialYear: number;
  financialYearsMigrated: boolean;
  financialYears: Record<string, FinancialYearBucket>;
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

export function createCleanBusinessSnapshot(options?: {
  dataGeneration?: number;
  serverUrl?: string;
}): PersistedAkhataSnapshotV1 {
  return {
    version: AKHATA_STORAGE_VERSION,
    seeded: true,
    dataGeneration: options?.dataGeneration ?? 1,
    serverSeq: 0,
    pendingMutations: [],
    activeFinancialYear: getFinancialYearStartForDate(getLocalTodayCalendarDay()),
    financialYearsMigrated: true,
    financialYears: {},
    accounts: [],
    employees: [],
    products: [],
    appSettings: {
      ...DEFAULT_APP_SETTINGS,
      serverUrl: options?.serverUrl ?? DEFAULT_APP_SETTINGS.serverUrl,
    },
    vouchers: [],
    txVouchers: [],
    cashBankVouchers: [],
    jvVouchers: [],
    uchlakVouchers: [],
  };
}

export function createSeededSnapshot(): PersistedAkhataSnapshotV1 {
  const sample = cloneSampleData();
  const currentYear = getFinancialYearStartForDate(getLocalTodayCalendarDay());
  return {
    version: AKHATA_STORAGE_VERSION,
    seeded: true,
    dataGeneration: 1,
    serverSeq: 0,
    pendingMutations: [],
    activeFinancialYear: currentYear,
    financialYearsMigrated: true,
    financialYears: {
      [String(currentYear)]: createEmptyFinancialYearBucket(currentYear),
    },
    accounts: sample.accounts.map((acc) => ({
      ...acc,
      openingBalancePaise: 0,
    })),
    employees: sample.employees,
    products: sample.products,
    appSettings: { ...DEFAULT_APP_SETTINGS },
    vouchers: [],
    txVouchers: [],
    cashBankVouchers: [],
    jvVouchers: [],
    uchlakVouchers: [],
  };
}

/**
 * Idempotently migrates a legacy snapshot (without `financialYearsMigrated: true`)
 * into April-March FinancialYearBuckets. Safe to rerun without duplicating
 * balances, stock, or vouchers.
 */
export function migrateSnapshotToFinancialYears(
  snapshot: PersistedAkhataSnapshotV1,
  currentYear: number = getFinancialYearStartForDate(getLocalTodayCalendarDay()),
): PersistedAkhataSnapshotV1 {
  if (
    snapshot.financialYearsMigrated === true &&
    snapshot.financialYears &&
    typeof snapshot.financialYears === 'object' &&
    Object.keys(snapshot.financialYears).length > 0
  ) {
    const clonedYears: Record<string, FinancialYearBucket> = {};
    for (const [k, b] of Object.entries(snapshot.financialYears)) {
      const cloned = cloneFinancialYearBucket(b);
      cloned.openingStockByKey = migrateOpeningStockKeys(cloned.openingStockByKey);
      clonedYears[k] = cloned;
    }
    const activeYear =
      typeof snapshot.activeFinancialYear === 'number' &&
        clonedYears[String(snapshot.activeFinancialYear)]
        ? snapshot.activeFinancialYear
        : Number(Object.keys(clonedYears).sort()[0] ?? currentYear);
    return {
      ...snapshot,
      activeFinancialYear: activeYear,
      financialYearsMigrated: true,
      financialYears: clonedYears,
    };
  }

  const buckets: Record<string, FinancialYearBucket> = {};
  const ensureBucket = (year: number): FinancialYearBucket => {
    const key = String(year);
    if (!buckets[key]) {
      buckets[key] = createEmptyFinancialYearBucket(year);
    }
    return buckets[key];
  };

  ensureBucket(currentYear);

  for (const v of snapshot.vouchers) {
    ensureBucket(getFinancialYearStartForDate(v.date)).vouchers.push({ ...v });
  }
  for (const tv of snapshot.txVouchers) {
    ensureBucket(getFinancialYearStartForDate(tv.date)).txVouchers.push({
      ...tv,
      lines: tv.lines.map((l) => ({ ...l })),
    });
  }
  for (const cb of snapshot.cashBankVouchers) {
    ensureBucket(getFinancialYearStartForDate(cb.date)).cashBankVouchers.push({
      ...cb,
      lines: cb.lines.map((l) => ({ ...l })),
    });
  }
  for (const jv of snapshot.jvVouchers) {
    ensureBucket(getFinancialYearStartForDate(jv.date)).jvVouchers.push({
      ...jv,
      lines: jv.lines.map((l) => ({ ...l })),
    });
  }
  for (const uc of snapshot.uchlakVouchers) {
    ensureBucket(getFinancialYearStartForDate(uc.date)).uchlakVouchers.push({
      ...uc,
      jamaLines: uc.jamaLines.map((l) => ({ ...l })),
      udharLines: uc.udharLines.map((l) => ({ ...l })),
    });
  }

  // Apply existing account opening figures once into the earliest migrated year
  const sortedYears = Object.keys(buckets)
    .map((k) => Number.parseInt(k, 10))
    .sort((a, b) => a - b);
  const earliestYear = sortedYears[0] ?? currentYear;
  const earliestBucket = ensureBucket(earliestYear);
  for (const acc of snapshot.accounts) {
    if (acc.openingBalancePaise !== 0) {
      earliestBucket.openingBalancesByAccountId[acc.id] = acc.openingBalancePaise;
    }
  }

  const activeYear = buckets[String(currentYear)] ? currentYear : earliestYear;
  return {
    ...snapshot,
    activeFinancialYear: activeYear,
    financialYearsMigrated: true,
    financialYears: buckets,
  };
}

export function cloneSnapshot(
  snapshot: PersistedAkhataSnapshotV1,
): PersistedAkhataSnapshotV1 {
  const clonedYears: Record<string, FinancialYearBucket> = {};
  if (snapshot.financialYears && typeof snapshot.financialYears === 'object') {
    for (const [k, b] of Object.entries(snapshot.financialYears)) {
      clonedYears[k] = cloneFinancialYearBucket(b);
    }
  }
  return {
    version: AKHATA_STORAGE_VERSION,
    seeded: true,
    dataGeneration: typeof snapshot.dataGeneration === 'number' ? snapshot.dataGeneration : 1,
    serverSeq: typeof snapshot.serverSeq === 'number' ? snapshot.serverSeq : 0,
    pendingMutations: Array.isArray(snapshot.pendingMutations)
      ? snapshot.pendingMutations.map((m) => ({
        ...m,
        payload: m.payload ? { ...m.payload } : {},
      }))
      : [],
    activeFinancialYear:
      snapshot.activeFinancialYear ?? getFinancialYearStartForDate(getLocalTodayCalendarDay()),
    financialYearsMigrated: Boolean(snapshot.financialYearsMigrated),
    financialYears: clonedYears,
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

      const migrated = migrateSnapshotToFinancialYears(parsed);
      const loaded = cloneSnapshot(migrated);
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
