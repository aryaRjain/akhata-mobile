import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AkhataLogo } from './components/LedgerIcons';
import { NoticeModal } from './components/NoticeModal';
import { createDefaultStorageBackend } from './defaultStorageBackend';
import {
  type DeleteJvOutcome,
  type SaveJvDraftInput,
  type SaveJvOutcome,
  type SaveUchlakDraftInput,
  type SaveUchlakOutcome,
  deleteJvVoucher,
  saveJvVoucher,
  saveUchlakVoucher,
} from './jvUchlak';
import { getDefaultLedgerDateRange, getLocalTodayCalendarDay } from './ledgerMath';
import { projectAllVouchersToLedgerEntries } from './postingEngine';
import {
  type AccountDraftInput,
  type DeleteOutcome,
  type EmployeeDraftInput,
  type ProductDraftInput,
  type SaveOutcome,
  deleteAccountRecord,
  deleteEmployeeRecord,
  deleteProductRecord,
  saveAccountRecord,
  saveEmployeeRecord,
  saveProductRecord,
} from './masterData';
import {
  type DeleteCashBankOutcome,
  type SaveCashBankDraftInput,
  type SaveCashBankOutcome,
  deleteCashBankVoucher,
  saveCashBankVoucher,
} from './receiptPayment';
import { getDefaultBalancesDateRange } from './reportsMath';
import {
  type DeleteTransactionOutcome,
  type SaveTransactionDraftInput,
  type SaveTransactionOutcome,
  deleteTransactionVoucher,
  saveTransactionVoucher,
} from './salesPurchase';
import { cloneSampleData } from './sampleData';
import {
  type AppSettingsDraft,
  type AppSettingsState,
  type SaveSettingsOutcome,
  DEFAULT_APP_SETTINGS,
  validateAndBuildSettings,
} from './settingsAndPassword';
import {
  type PersistedAkhataSnapshotV1,
  AKHATA_STORAGE_VERSION,
  cloneSnapshot,
  createDurableStore,
} from './storage';
import { LedgerColors } from './theme';
import type {
  AccountRecord,
  CashBankVoucher,
  CashBankVoucherKind,
  DateRange,
  EmployeeRecord,
  JvVoucher,
  ProductRecord,
  SalesPurchaseVoucher,
  TransactionVoucherKind,
  UchlakVoucher,
  VoucherEntry,
} from './types';

export type TransactionReturnTarget =
  | 'sales'
  | 'purchase'
  | 'receipts'
  | 'payments'
  | 'jv'
  | 'uchlak';

export interface PendingAccountReturn {
  target: TransactionReturnTarget;
  slot?: 'header' | 'line';
  account: AccountRecord;
}

export interface PendingProductReturn {
  target: 'sales' | 'purchase';
  product: ProductRecord;
}

interface LedgerStateContextValue {
  isStorageReady: boolean;
  accounts: AccountRecord[];
  employees: EmployeeRecord[];
  products: ProductRecord[];
  vouchers: VoucherEntry[];
  txVouchers: SalesPurchaseVoucher[];
  cashBankVouchers: CashBankVoucher[];
  jvVouchers: JvVoucher[];
  uchlakVouchers: UchlakVoucher[];
  selectedAccountId: string | null;
  selectedAccount: AccountRecord | null;
  dateRange: DateRange;
  balancesDateRange: DateRange;
  appSettings: AppSettingsState;
  pendingAccountReturn: PendingAccountReturn | null;
  pendingProductReturn: PendingProductReturn | null;
  setSelectedAccountId: (id: string | null) => void;
  setDateRange: (range: DateRange) => void;
  setBalancesDateRange: (range: DateRange) => void;
  saveAppSettings: (draft: AppSettingsDraft) => Promise<SaveSettingsOutcome>;
  setPendingAccountReturn: (payload: PendingAccountReturn | null) => void;
  setPendingProductReturn: (payload: PendingProductReturn | null) => void;
  refreshSampleData: () => Promise<void>;
  saveEmployee: (draft: EmployeeDraftInput) => Promise<SaveOutcome<EmployeeRecord>>;
  deleteEmployee: (id: string | null) => Promise<DeleteOutcome<EmployeeRecord>>;
  saveProduct: (draft: ProductDraftInput) => Promise<SaveOutcome<ProductRecord>>;
  deleteProduct: (id: string | null) => Promise<DeleteOutcome<ProductRecord>>;
  saveAccount: (
    draft: AccountDraftInput,
    options?: { selectAfterSave?: boolean },
  ) => Promise<SaveOutcome<AccountRecord>>;
  deleteAccount: (id: string | null) => Promise<DeleteOutcome<AccountRecord>>;
  saveTxVoucher: (draft: SaveTransactionDraftInput) => Promise<SaveTransactionOutcome>;
  deleteTxVoucher: (
    id: string | null,
    kind: TransactionVoucherKind,
  ) => Promise<DeleteTransactionOutcome>;
  saveCashBank: (draft: SaveCashBankDraftInput) => Promise<SaveCashBankOutcome>;
  deleteCashBank: (
    id: string | null,
    kind: CashBankVoucherKind,
  ) => Promise<DeleteCashBankOutcome>;
  saveJv: (draft: SaveJvDraftInput) => Promise<SaveJvOutcome>;
  deleteJv: (id: string | null) => Promise<DeleteJvOutcome>;
  saveUchlak: (draft: SaveUchlakDraftInput) => Promise<SaveUchlakOutcome>;
}

const LedgerStateContext = createContext<LedgerStateContextValue | null>(null);

function emptyUnloadedSnapshot(): PersistedAkhataSnapshotV1 {
  return {
    version: AKHATA_STORAGE_VERSION,
    seeded: true,
    accounts: [],
    employees: [],
    products: [],
    appSettings: { ...DEFAULT_APP_SETTINGS },
    vouchers: [],
    txVouchers: [],
    cashBankVouchers: [],
    jvVouchers: [],
    uchlakVouchers: [],
  };
}

export function LedgerStateProvider({ children }: { children: React.ReactNode }) {
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [vouchers, setVouchers] = useState<VoucherEntry[]>([]);
  const [txVouchers, setTxVouchers] = useState<SalesPurchaseVoucher[]>([]);
  const [cashBankVouchers, setCashBankVouchers] = useState<CashBankVoucher[]>([]);
  const [jvVouchers, setJvVouchers] = useState<JvVoucher[]>([]);
  const [uchlakVouchers, setUchlakVouchers] = useState<UchlakVoucher[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettingsState>(DEFAULT_APP_SETTINGS);

  // Transient UI & navigation state (never persisted)
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>(() =>
    getDefaultLedgerDateRange(getLocalTodayCalendarDay()),
  );
  const [balancesDateRange, setBalancesDateRange] = useState<DateRange>(() =>
    getDefaultBalancesDateRange(getLocalTodayCalendarDay()),
  );
  const [pendingAccountReturn, setPendingAccountReturn] =
    useState<PendingAccountReturn | null>(null);
  const [pendingProductReturn, setPendingProductReturn] =
    useState<PendingProductReturn | null>(null);

  const storeRef = useRef<ReturnType<typeof createDurableStore> | null>(null);
  const workingSnapshotRef = useRef<PersistedAkhataSnapshotV1>(emptyUnloadedSnapshot());

  const applySnapshotToState = useCallback((snap: PersistedAkhataSnapshotV1) => {
    setAccounts(snap.accounts);
    setEmployees(snap.employees);
    setProducts(snap.products);
    setVouchers(snap.vouchers);
    setTxVouchers(snap.txVouchers);
    setCashBankVouchers(snap.cashBankVouchers);
    setJvVouchers(snap.jvVouchers);
    setUchlakVouchers(snap.uchlakVouchers);
    setAppSettings(snap.appSettings);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const store = createDurableStore(createDefaultStorageBackend());
    storeRef.current = store;

    store.loadOrSeed().then((res) => {
      if (cancelled) return;
      const loadedSnap = res.ok ? res.snapshot : res.fallbackSnapshot;
      workingSnapshotRef.current = cloneSnapshot(loadedSnap);
      applySnapshotToState(loadedSnap);
      if (!res.ok) {
        setStorageNotice(res.error);
      }
      setIsStorageReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [applySnapshotToState]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId],
  );

  const commitNextSnapshot = useCallback(
    async (
      nextSnapshot: PersistedAkhataSnapshotV1,
    ): Promise<{ ok: true; snapshot: PersistedAkhataSnapshotV1 } | { ok: false; error: string }> => {
      const store = storeRef.current;
      if (!isStorageReady || !store) {
        return {
          ok: false,
          error: 'Local storage is still initializing. Please try again in a moment.',
        };
      }

      workingSnapshotRef.current = cloneSnapshot(nextSnapshot);
      const persisted = await store.persistSnapshot(nextSnapshot);
      if (!persisted.ok) {
        workingSnapshotRef.current = cloneSnapshot(persisted.previousSnapshot);
        applySnapshotToState(persisted.previousSnapshot);
        return { ok: false, error: persisted.error };
      }

      applySnapshotToState(persisted.snapshot);
      return { ok: true, snapshot: persisted.snapshot };
    },
    [isStorageReady, applySnapshotToState],
  );

  /**
   * Reloads demonstration statement voucher rows without wiping saved master edits,
   * settings, or session transaction vouchers.
   */
  const refreshSampleData = useCallback(async () => {
    const fresh = cloneSampleData();
    const nextSnap: PersistedAkhataSnapshotV1 = {
      ...workingSnapshotRef.current,
      vouchers: fresh.vouchers,
    };
    const res = await commitNextSnapshot(nextSnap);
    if (!res.ok) {
      setStorageNotice(res.error);
    }
  }, [commitNextSnapshot]);

  const saveAppSettings = useCallback(
    async (draft: AppSettingsDraft): Promise<SaveSettingsOutcome> => {
      const outcome = validateAndBuildSettings(draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        appSettings: outcome.settings,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveEmployee = useCallback(
    async (draft: EmployeeDraftInput): Promise<SaveOutcome<EmployeeRecord>> => {
      const outcome = saveEmployeeRecord(workingSnapshotRef.current.employees, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        employees: outcome.records,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteEmployee = useCallback(
    async (id: string | null): Promise<DeleteOutcome<EmployeeRecord>> => {
      const outcome = deleteEmployeeRecord(workingSnapshotRef.current.employees, id);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        employees: outcome.records,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveProduct = useCallback(
    async (draft: ProductDraftInput): Promise<SaveOutcome<ProductRecord>> => {
      const outcome = saveProductRecord(workingSnapshotRef.current.products, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        products: outcome.records,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteProduct = useCallback(
    async (id: string | null): Promise<DeleteOutcome<ProductRecord>> => {
      const outcome = deleteProductRecord(
        workingSnapshotRef.current.products,
        id,
        workingSnapshotRef.current.txVouchers,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        products: outcome.records,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveAccount = useCallback(
    async (
      draft: AccountDraftInput,
      options?: { selectAfterSave?: boolean },
    ): Promise<SaveOutcome<AccountRecord>> => {
      const outcome = saveAccountRecord(workingSnapshotRef.current.accounts, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        accounts: outcome.records,
      });
      if (!res.ok) return { ok: false, error: res.error };
      if (options?.selectAfterSave) {
        setSelectedAccountId(outcome.record.id);
      }
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteAccount = useCallback(
    async (id: string | null): Promise<DeleteOutcome<AccountRecord>> => {
      const cur = workingSnapshotRef.current;
      const outcome = deleteAccountRecord(
        cur.accounts,
        cur.vouchers,
        id,
        cur.txVouchers,
        cur.cashBankVouchers,
        cur.jvVouchers,
        cur.uchlakVouchers,
      );
      if (!outcome.ok) return outcome;
      const cleanedProducts = id
        ? cur.products.map((p) =>
            p.customerIds.includes(id)
              ? { ...p, customerIds: p.customerIds.filter((cid) => cid !== id) }
              : p,
          )
        : cur.products;

      const res = await commitNextSnapshot({
        ...cur,
        accounts: outcome.records,
        products: cleanedProducts,
      });
      if (!res.ok) return { ok: false, error: res.error };
      if (selectedAccountId === id) {
        setSelectedAccountId(null);
      }
      return outcome;
    },
    [commitNextSnapshot, selectedAccountId],
  );

  const saveTxVoucher = useCallback(
    async (draft: SaveTransactionDraftInput): Promise<SaveTransactionOutcome> => {
      const outcome = saveTransactionVoucher(workingSnapshotRef.current.txVouchers, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        txVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteTxVoucher = useCallback(
    async (
      id: string | null,
      kind: TransactionVoucherKind,
    ): Promise<DeleteTransactionOutcome> => {
      const outcome = deleteTransactionVoucher(
        workingSnapshotRef.current.txVouchers,
        id,
        kind,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        txVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveCashBank = useCallback(
    async (draft: SaveCashBankDraftInput): Promise<SaveCashBankOutcome> => {
      const outcome = saveCashBankVoucher(
        workingSnapshotRef.current.cashBankVouchers,
        draft,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        cashBankVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteCashBank = useCallback(
    async (
      id: string | null,
      kind: CashBankVoucherKind,
    ): Promise<DeleteCashBankOutcome> => {
      const outcome = deleteCashBankVoucher(
        workingSnapshotRef.current.cashBankVouchers,
        id,
        kind,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        cashBankVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveJv = useCallback(
    async (draft: SaveJvDraftInput): Promise<SaveJvOutcome> => {
      const outcome = saveJvVoucher(workingSnapshotRef.current.jvVouchers, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        jvVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteJv = useCallback(
    async (id: string | null): Promise<DeleteJvOutcome> => {
      const outcome = deleteJvVoucher(workingSnapshotRef.current.jvVouchers, id);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        jvVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveUchlak = useCallback(
    async (draft: SaveUchlakDraftInput): Promise<SaveUchlakOutcome> => {
      const outcome = saveUchlakVoucher(workingSnapshotRef.current.uchlakVouchers, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot({
        ...workingSnapshotRef.current,
        uchlakVouchers: outcome.vouchers,
      });
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const effectiveVouchers = useMemo(
    () =>
      projectAllVouchersToLedgerEntries({
        baseVouchers: vouchers,
        txVouchers,
        cashBankVouchers,
        jvVouchers,
        uchlakVouchers,
        accounts,
      }),
    [vouchers, txVouchers, cashBankVouchers, jvVouchers, uchlakVouchers, accounts],
  );

  const value = useMemo<LedgerStateContextValue>(
    () => ({
      isStorageReady,
      accounts,
      employees,
      products,
      vouchers: effectiveVouchers,
      txVouchers,
      cashBankVouchers,
      jvVouchers,
      uchlakVouchers,
      selectedAccountId,
      selectedAccount,
      dateRange,
      balancesDateRange,
      appSettings,
      pendingAccountReturn,
      pendingProductReturn,
      setSelectedAccountId,
      setDateRange,
      setBalancesDateRange,
      saveAppSettings,
      setPendingAccountReturn,
      setPendingProductReturn,
      refreshSampleData,
      saveEmployee,
      deleteEmployee,
      saveProduct,
      deleteProduct,
      saveAccount,
      deleteAccount,
      saveTxVoucher,
      deleteTxVoucher,
      saveCashBank,
      deleteCashBank,
      saveJv,
      deleteJv,
      saveUchlak,
    }),
    [
      isStorageReady,
      accounts,
      employees,
      products,
      effectiveVouchers,
      txVouchers,
      cashBankVouchers,
      jvVouchers,
      uchlakVouchers,
      selectedAccountId,
      selectedAccount,
      dateRange,
      balancesDateRange,
      appSettings,
      pendingAccountReturn,
      pendingProductReturn,
      refreshSampleData,
      saveAppSettings,
      saveEmployee,
      deleteEmployee,
      saveProduct,
      deleteProduct,
      saveAccount,
      deleteAccount,
      saveTxVoucher,
      deleteTxVoucher,
      saveCashBank,
      deleteCashBank,
      saveJv,
      deleteJv,
      saveUchlak,
    ],
  );

  return (
    <LedgerStateContext.Provider value={value}>
      {isStorageReady ? (
        children
      ) : (
        <View style={styles.loadingScreen}>
          <AkhataLogo size={88} />
          <Text style={styles.loadingText}>Loading local data...</Text>
        </View>
      )}
      <NoticeModal
        visible={storageNotice !== null}
        title="Local Storage Notice"
        message={storageNotice ?? ''}
        onClose={() => setStorageNotice(null)}
      />
    </LedgerStateContext.Provider>
  );
}

export function useLedgerState(): LedgerStateContextValue {
  const ctx = useContext(LedgerStateContext);
  if (!ctx) {
    throw new Error('useLedgerState must be used inside LedgerStateProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
  },
});
