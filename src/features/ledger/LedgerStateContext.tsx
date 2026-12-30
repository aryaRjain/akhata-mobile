import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import {
  loadAuthSessionForProfile,
  saveAuthSessionForProfile,
} from './authSessionStorage';
import { AkhataLogo } from './components/LedgerIcons';
import { NoticeModal } from './components/NoticeModal';
import {
  type ConnectionProfileId,
  type ConnectionProfilesState,
  createDefaultConnectionProfiles,
  getActiveProfileUrl,
  getScopedStoreKey,
  loadConnectionProfiles,
  saveConnectionProfiles,
  testServerConnection,
  validateProfileUrl,
} from './connectionProfiles';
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
import {
  type DeleteYearPreview,
  applyFinancialYearOpeningBalances,
  buildDeleteYearPreview,
  cloneFinancialYearBucket,
  computeYearClosingBalances,
  createEmptyFinancialYearBucket,
  getDefaultRangeForFinancialYear,
  getFinancialYearStartForDate,
  transferStockInventoryForBucket,
  validateDateInActiveFinancialYear,
} from './financialYears';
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
  createCleanBusinessSnapshot,
  createDurableStore,
} from './storage';
import {
  type ActiveSessionInfo,
  type AmcStatusSummary,
  type AuthSession,
  type RealtimeSubscription,
  changeLoginPasswordOnServer,
  checkServerSyncSeq,
  createMutationId,
  flushPendingMutationsToServer,
  listActiveSessions,
  logoutServerSession,
  ownerResetUserPasswordOnServer,
  pullRemoteBusinessState,
  redeemAmcKey,
  registerOrLoginBusiness,
  restoreServerSession,
  revokeBusinessSession,
  subscribeToRealtimeUpdates,
  verifyExportWithServer,
} from './syncClient';
import { LedgerColors } from './theme';
import type {
  AccountRecord,
  CashBankVoucher,
  CashBankVoucherKind,
  DateRange,
  EmployeeRecord,
  FinancialYearBucket,
  JvVoucher,
  PendingSyncMutation,
  ProductRecord,
  SalesPurchaseVoucher,
  SyncStatus,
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
  activeFinancialYear: number;
  financialYears: Record<string, FinancialYearBucket>;
  openingStockByKey: Record<string, number>;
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
  switchFinancialYear: (year: number) => Promise<{ ok: true } | { ok: false; error: string }>;
  createNewFinancialYear: () => Promise<
    { ok: true; year: number; created: boolean } | { ok: false; error: string }
  >;
  transferBalancesFromPreviousYear: (
    sourceYear: number,
    destYear: number,
  ) => Promise<{ ok: true; alreadyCompleted: boolean } | { ok: false; error: string }>;
  transferStockFromPreviousYear: (
    sourceYear: number,
    destYear: number,
  ) => Promise<{ ok: true; alreadyCompleted: boolean } | { ok: false; error: string }>;
  getDeleteFinancialYearInfo: (
    targetYear: number,
  ) => { ok: true; preview: DeleteYearPreview } | { ok: false; error: string };
  deleteFinancialYear: (
    targetYear: number,
  ) => Promise<{ ok: true; nextActiveYear: number } | { ok: false; error: string }>;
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
  connectionProfiles: ConnectionProfilesState;
  activeServerUrl: string;
  authReady: boolean;
  authSession: AuthSession | null;
  amcStatus: AmcStatusSummary | null;
  isReconnecting: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  pendingMutationCount: number;
  switchConnectionProfile: (
    profile: ConnectionProfileId,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  updateConnectionProfileUrl: (
    profile: ConnectionProfileId,
    url: string,
  ) => Promise<{ ok: true; url: string } | { ok: false; error: string }>;
  testProfileConnection: (
    profile: ConnectionProfileId,
    url: string,
  ) => Promise<{ ok: true; url: string; latencyMs: number } | { ok: false; error: string }>;
  signInToBusiness: (input: {
    mode: 'register' | 'login';
    businessId: string;
    businessName?: string;
    username: string;
    password: string;
    role?: 'owner' | 'staff';
  }) => Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }>;
  signOutBusiness: () => Promise<void>;
  syncNow: () => Promise<{ ok: true } | { ok: false; error: string }>;
  getBusinessCounts: () => {
    accounts: number;
    products: number;
    employees: number;
    financialYears: number;
    vouchers: number;
  };
  redeemAmcLicenseKey: (
    key: string,
  ) => Promise<{ ok: true; amc: AmcStatusSummary } | { ok: false; error: string }>;
  listSessions: () => Promise<
    { ok: true; sessions: ActiveSessionInfo[] } | { ok: false; error: string }
  >;
  revokeSession: (
    sessionId: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  verifyExportAccess: () => Promise<{ ok: true } | { ok: false; error: string }>;
  changeLoginPassword: (input: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
  ownerResetUserPassword: (input: {
    targetUsername: string;
    newPassword: string;
  }) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
}

const LedgerStateContext = createContext<LedgerStateContextValue | null>(null);

function emptyUnloadedSnapshot(): PersistedAkhataSnapshotV1 {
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

function getActiveBucket(snap: PersistedAkhataSnapshotV1): FinancialYearBucket {
  const key = String(snap.activeFinancialYear);
  return (
    snap.financialYears[key] ??
    createEmptyFinancialYearBucket(snap.activeFinancialYear)
  );
}

function withUpdatedActiveBucket(
  snap: PersistedAkhataSnapshotV1,
  updater: (bucket: FinancialYearBucket) => FinancialYearBucket,
): PersistedAkhataSnapshotV1 {
  const key = String(snap.activeFinancialYear);
  const nextBucket = updater(cloneFinancialYearBucket(getActiveBucket(snap)));
  return {
    ...snap,
    financialYears: {
      ...snap.financialYears,
      [key]: nextBucket,
    },
    vouchers: nextBucket.vouchers,
    txVouchers: nextBucket.txVouchers,
    cashBankVouchers: nextBucket.cashBankVouchers,
    jvVouchers: nextBucket.jvVouchers,
    uchlakVouchers: nextBucket.uchlakVouchers,
  };
}

export function LedgerStateProvider({ children }: { children: React.ReactNode }) {
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [connectionProfiles, setConnectionProfiles] = useState<ConnectionProfilesState>(
    () => createDefaultConnectionProfiles(),
  );
  const [authReady, setAuthReady] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [amcStatus, setAmcStatus] = useState<AmcStatusSummary | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingMutationCount, setPendingMutationCount] = useState<number>(0);

  const [activeFinancialYear, setActiveFinancialYear] = useState<number>(() =>
    getFinancialYearStartForDate(getLocalTodayCalendarDay()),
  );
  const [financialYears, setFinancialYears] = useState<
    Record<string, FinancialYearBucket>
  >({});
  const [openingStockByKey, setOpeningStockByKey] = useState<Record<string, number>>({});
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
  const connectionProfilesRef = useRef<ConnectionProfilesState>(connectionProfiles);
  const authSessionRef = useRef<AuthSession | null>(authSession);
  const realtimeSubRef = useRef<RealtimeSubscription | null>(null);
  const syncInFlightRef = useRef(false);

  const applySnapshotToState = useCallback((snap: PersistedAkhataSnapshotV1) => {
    const activeBucket = getActiveBucket(snap);
    setActiveFinancialYear(snap.activeFinancialYear);
    setFinancialYears(snap.financialYears);
    setOpeningStockByKey(activeBucket.openingStockByKey);
    setAccounts(applyFinancialYearOpeningBalances(snap.accounts, activeBucket));
    setEmployees(snap.employees);
    setProducts(snap.products);
    setVouchers(activeBucket.vouchers);
    setTxVouchers(activeBucket.txVouchers);
    setCashBankVouchers(activeBucket.cashBankVouchers);
    setJvVouchers(activeBucket.jvVouchers);
    setUchlakVouchers(activeBucket.uchlakVouchers);
    setAppSettings(snap.appSettings);
    setPendingMutationCount(snap.pendingMutations.length);
  }, []);

  const clearSignedOutState = useCallback(async () => {
    const profiles = connectionProfilesRef.current;
    const activeUrl = getActiveProfileUrl(profiles);
    realtimeSubRef.current?.close();
    realtimeSubRef.current = null;
    await saveAuthSessionForProfile(profiles.activeProfile, activeUrl, null);
    authSessionRef.current = null;
    setAuthSession(null);
    setAmcStatus(null);
    setIsReconnecting(false);
    setSyncStatus('offline');
    setSyncError(null);
    const empty = emptyUnloadedSnapshot();
    workingSnapshotRef.current = empty;
    applySnapshotToState(empty);
    setSelectedAccountId(null);
  }, [applySnapshotToState]);

  const runSyncCycle = useCallback(
    async (sessionOverride?: AuthSession | null): Promise<{ ok: true } | { ok: false; error: string }> => {
      const session = sessionOverride !== undefined ? sessionOverride : authSessionRef.current;
      const store = storeRef.current;
      if (!session || !store) {
        setSyncStatus('offline');
        setSyncError(null);
        return { ok: true };
      }
      if (syncInFlightRef.current) {
        return { ok: true };
      }
      syncInFlightRef.current = true;
      try {
        const curSnap = workingSnapshotRef.current;
        const outcome =
          curSnap.pendingMutations.length > 0
            ? await flushPendingMutationsToServer(session, curSnap)
            : await (async () => {
              const pulled = await pullRemoteBusinessState(session, curSnap);
              if (!pulled.ok) {
                return {
                  status: (pulled.authExpired || pulled.amcExpired ? 'needs-attention' : 'offline') as SyncStatus,
                  snapshot: curSnap,
                  authExpired: pulled.authExpired,
                  amcExpired: pulled.amcExpired,
                  amc: pulled.amc,
                  error: pulled.error,
                };
              }
              return {
                status: (pulled.resetDetected ? 'needs-attention' : 'synced') as SyncStatus,
                snapshot: pulled.snapshot,
                amc: pulled.amc,
                error: pulled.resetDetected ? 'Business data was reset by the owner.' : null,
              };
            })();

        if (outcome.authExpired) {
          await clearSignedOutState();
          return { ok: false, error: outcome.error ?? 'Session expired or revoked.' };
        }

        if (outcome.amc) {
          setAmcStatus(outcome.amc);
        }

        if (outcome.amcExpired) {
          setIsReconnecting(false);
          setSyncStatus('needs-attention');
          setSyncError(outcome.error);
          return { ok: false, error: outcome.error ?? 'Annual AMC has expired.' };
        }

        const persisted = await store.persistSnapshot(outcome.snapshot);
        const applied = persisted.ok ? persisted.snapshot : outcome.snapshot;
        workingSnapshotRef.current = cloneSnapshot(applied);
        applySnapshotToState(applied);
        setSyncStatus(outcome.status);
        setSyncError(outcome.error);
        setIsReconnecting(outcome.status === 'offline');
        if (outcome.error && outcome.status === 'needs-attention') {
          setStorageNotice(outcome.error);
          return { ok: false, error: outcome.error };
        }
        if (outcome.status === 'offline' && outcome.error) {
          return { ok: false, error: outcome.error };
        }
        return { ok: true };
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [applySnapshotToState, clearSignedOutState],
  );

  const openScopedStoreAndRealtime = useCallback(
    async (
      profiles: ConnectionProfilesState,
      session: AuthSession | null,
      options?: { initialCleanIfUnseeded?: boolean },
    ) => {
      realtimeSubRef.current?.close();
      realtimeSubRef.current = null;

      if (!session) {
        storeRef.current = null;
        const empty = emptyUnloadedSnapshot();
        workingSnapshotRef.current = empty;
        applySnapshotToState(empty);
        setIsStorageReady(true);
        setSyncStatus('offline');
        setSyncError(null);
        return;
      }

      const activeUrl = getActiveProfileUrl(profiles);
      const scopedKey = getScopedStoreKey(
        profiles.activeProfile,
        activeUrl,
        session.businessId,
      );
      const store = createDurableStore(createDefaultStorageBackend(), scopedKey);
      storeRef.current = store;

      const res = await store.loadOrSeed();
      let loadedSnap = res.ok ? res.snapshot : res.fallbackSnapshot;
      if (options?.initialCleanIfUnseeded) {
        loadedSnap = createCleanBusinessSnapshot({ serverUrl: activeUrl });
        await store.persistSnapshot(loadedSnap);
      }
      workingSnapshotRef.current = cloneSnapshot(loadedSnap);
      applySnapshotToState(loadedSnap);
      if (!res.ok) {
        setStorageNotice(res.error);
      }
      setIsStorageReady(true);

      setSyncStatus(loadedSnap.pendingMutations.length > 0 ? 'pending' : 'synced');
      setSyncError(null);
      await runSyncCycle(session);
      realtimeSubRef.current = subscribeToRealtimeUpdates(session, (ev) => {
        if (ev.amc) {
          setAmcStatus(ev.amc);
        }
        if (ev.event === 'amc-updated') {
          if (ev.amc?.isActive) {
            void runSyncCycle();
          }
          return;
        }
        if (ev.event === 'state-updated') {
          void runSyncCycle();
        }
      });
    },
    [applySnapshotToState, runSyncCycle],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profiles = await loadConnectionProfiles();
      if (cancelled) return;
      connectionProfilesRef.current = profiles;
      setConnectionProfiles(profiles);

      const activeUrl = getActiveProfileUrl(profiles);
      const savedSession = await loadAuthSessionForProfile(
        profiles.activeProfile,
        activeUrl,
      );

      // Verify saved session (Android SecureStore token or Web HttpOnly cookie) before showing any business screen
      const restored = await restoreServerSession(activeUrl, savedSession?.token);
      if (cancelled) return;

      if (restored.ok) {
        const verifiedSession: AuthSession = {
          ...restored.session,
          token: savedSession?.token ?? restored.session.token,
        };
        await saveAuthSessionForProfile(
          profiles.activeProfile,
          activeUrl,
          verifiedSession,
        );
        authSessionRef.current = verifiedSession;
        setAuthSession(verifiedSession);
        setAmcStatus(verifiedSession.amc ?? null);
        setIsReconnecting(false);
        await openScopedStoreAndRealtime(profiles, verifiedSession);
      } else if (restored.networkError && savedSession) {
        // Server temporarily unreachable: remember user and show Reconnecting
        authSessionRef.current = savedSession;
        setAuthSession(savedSession);
        setAmcStatus(savedSession.amc ?? null);
        setIsReconnecting(true);
        await openScopedStoreAndRealtime(profiles, savedSession);
      } else {
        // Unauthorized or no saved session -> force Sign In, do not expose cached accounting data
        await saveAuthSessionForProfile(profiles.activeProfile, activeUrl, null);
        authSessionRef.current = null;
        setAuthSession(null);
        setAmcStatus(null);
        setIsReconnecting(false);
        await openScopedStoreAndRealtime(profiles, null);
      }

      if (!cancelled) {
        setAuthReady(true);
      }
    })();

    return () => {
      cancelled = true;
      realtimeSubRef.current?.close();
      realtimeSubRef.current = null;
    };
  }, [openScopedStoreAndRealtime]);

  useEffect(() => {
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && authSessionRef.current) {
        void runSyncCycle();
      }
    });
    const onWebOnline = () => {
      if (authSessionRef.current) {
        void runSyncCycle();
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', onWebOnline);
    }
    return () => {
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', onWebOnline);
      }
    };
  }, [runSyncCycle]);

  // Automatic background retry when offline or pending mutations exist
  useEffect(() => {
    if (!authSession) return;
    if (syncStatus !== 'offline' && syncStatus !== 'pending' && !isReconnecting) {
      return;
    }
    const timer = setInterval(() => {
      if (authSessionRef.current) {
        void runSyncCycle();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [authSession, syncStatus, isReconnecting, runSyncCycle]);

  // Lightweight 5s foreground poll checking serverSeq so multi-user updates sync automatically
  useEffect(() => {
    if (!authSession) return;
    let cancelled = false;
    const timer = setInterval(() => {
      if (cancelled || AppState.currentState !== 'active') return;
      const session = authSessionRef.current;
      if (!session || syncInFlightRef.current) return;

      void (async () => {
        const res = await checkServerSyncSeq(session);
        if (cancelled) return;
        if (res.ok) {
          const cur = workingSnapshotRef.current;
          if (
            res.serverSeq !== cur.serverSeq ||
            res.dataGeneration !== cur.dataGeneration ||
            cur.pendingMutations.length > 0
          ) {
            await runSyncCycle(session);
          }
        } else if (res.authExpired) {
          await clearSignedOutState();
        } else if (res.unsupported) {
          await runSyncCycle(session);
        }
      })();
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [authSession, runSyncCycle, clearSignedOutState]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId],
  );

  const commitNextSnapshot = useCallback(
    async (
      nextSnapshot: PersistedAkhataSnapshotV1,
      syncOp?: { kind: string; payload: Record<string, unknown> },
    ): Promise<{ ok: true; snapshot: PersistedAkhataSnapshotV1 } | { ok: false; error: string }> => {
      const store = storeRef.current;
      if (!isStorageReady || !store) {
        return {
          ok: false,
          error: 'Local storage is still initializing. Please try again in a moment.',
        };
      }

      let snapshotToSave = cloneSnapshot(nextSnapshot);
      const activeSession = authSessionRef.current;
      if (syncOp && activeSession) {
        const queued: PendingSyncMutation = {
          mutationId: createMutationId(),
          baseGeneration: workingSnapshotRef.current.dataGeneration,
          kind: syncOp.kind,
          payload: syncOp.payload,
          createdAt: new Date().toISOString(),
        };
        snapshotToSave = {
          ...snapshotToSave,
          pendingMutations: [...snapshotToSave.pendingMutations, queued],
        };
      }

      workingSnapshotRef.current = cloneSnapshot(snapshotToSave);
      const persisted = await store.persistSnapshot(snapshotToSave);
      if (!persisted.ok) {
        workingSnapshotRef.current = cloneSnapshot(persisted.previousSnapshot);
        applySnapshotToState(persisted.previousSnapshot);
        return { ok: false, error: persisted.error };
      }

      applySnapshotToState(persisted.snapshot);
      if (syncOp && activeSession) {
        setSyncStatus('pending');
        void runSyncCycle(activeSession);
      }
      return { ok: true, snapshot: persisted.snapshot };
    },
    [isStorageReady, applySnapshotToState, runSyncCycle],
  );

  /**
   * Refreshes the in-memory view from the latest persisted snapshot without
   * injecting any sample transactions.
   */
  const refreshSampleData = useCallback(async () => {
    const store = storeRef.current;
    if (!store) return;
    const hydrated = await store.loadOrSeed();
    if (!hydrated.ok) {
      setStorageNotice(hydrated.error);
      return;
    }
    workingSnapshotRef.current = cloneSnapshot(hydrated.snapshot);
    applySnapshotToState(hydrated.snapshot);
  }, [applySnapshotToState]);

  const saveAppSettings = useCallback(
    async (draft: AppSettingsDraft): Promise<SaveSettingsOutcome> => {
      const outcome = validateAndBuildSettings(draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        {
          ...workingSnapshotRef.current,
          appSettings: outcome.settings,
        },
        { kind: 'saveSettings', payload: { settings: outcome.settings } },
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveEmployee = useCallback(
    async (draft: EmployeeDraftInput): Promise<SaveOutcome<EmployeeRecord>> => {
      const outcome = saveEmployeeRecord(workingSnapshotRef.current.employees, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        {
          ...workingSnapshotRef.current,
          employees: outcome.records,
        },
        { kind: 'upsertEmployee', payload: { record: outcome.record } },
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteEmployee = useCallback(
    async (id: string | null): Promise<DeleteOutcome<EmployeeRecord>> => {
      const outcome = deleteEmployeeRecord(workingSnapshotRef.current.employees, id);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        {
          ...workingSnapshotRef.current,
          employees: outcome.records,
        },
        id ? { kind: 'deleteEmployee', payload: { id } } : undefined,
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveProduct = useCallback(
    async (draft: ProductDraftInput): Promise<SaveOutcome<ProductRecord>> => {
      const outcome = saveProductRecord(workingSnapshotRef.current.products, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        {
          ...workingSnapshotRef.current,
          products: outcome.records,
        },
        { kind: 'upsertProduct', payload: { record: outcome.record } },
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteProduct = useCallback(
    async (id: string | null): Promise<DeleteOutcome<ProductRecord>> => {
      const allTxAcrossYears = Object.values(
        workingSnapshotRef.current.financialYears,
      ).flatMap((b) => b.txVouchers);
      const outcome = deleteProductRecord(
        workingSnapshotRef.current.products,
        id,
        allTxAcrossYears,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        {
          ...workingSnapshotRef.current,
          products: outcome.records,
        },
        id ? { kind: 'deleteProduct', payload: { id } } : undefined,
      );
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
      const cur = workingSnapshotRef.current;
      const curAccounts = applyFinancialYearOpeningBalances(
        cur.accounts,
        getActiveBucket(cur),
      );
      const outcome = saveAccountRecord(curAccounts, draft);
      if (!outcome.ok) return outcome;
      const nextSnap = withUpdatedActiveBucket(
        {
          ...cur,
          accounts: outcome.records.map((a) => ({ ...a, openingBalancePaise: 0 })),
        },
        (bucket) => {
          const nextOpenings = { ...bucket.openingBalancesByAccountId };
          if (outcome.record.openingBalancePaise === 0) {
            delete nextOpenings[outcome.record.id];
          } else {
            nextOpenings[outcome.record.id] = outcome.record.openingBalancePaise;
          }
          return {
            ...bucket,
            openingBalancesByAccountId: nextOpenings,
          };
        },
      );
      const res = await commitNextSnapshot(nextSnap, {
        kind: 'upsertAccount',
        payload: {
          record: outcome.record,
          openingBalancePaise: outcome.record.openingBalancePaise,
        },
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
      const allBuckets = Object.values(cur.financialYears);
      const outcome = deleteAccountRecord(
        cur.accounts,
        allBuckets.flatMap((b) => b.vouchers),
        id,
        allBuckets.flatMap((b) => b.txVouchers),
        allBuckets.flatMap((b) => b.cashBankVouchers),
        allBuckets.flatMap((b) => b.jvVouchers),
        allBuckets.flatMap((b) => b.uchlakVouchers),
      );
      if (!outcome.ok) return outcome;
      const cleanedProducts = id
        ? cur.products.map((p) =>
          p.customerIds.includes(id)
            ? { ...p, customerIds: p.customerIds.filter((cid) => cid !== id) }
            : p,
        )
        : cur.products;

      const res = await commitNextSnapshot(
        {
          ...cur,
          accounts: outcome.records,
          products: cleanedProducts,
        },
        id ? { kind: 'deleteAccount', payload: { id } } : undefined,
      );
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
      const cur = workingSnapshotRef.current;
      const dateCheck = validateDateInActiveFinancialYear(
        draft.date,
        cur.activeFinancialYear,
      );
      if (!dateCheck.ok) return dateCheck;
      const bucket = getActiveBucket(cur);
      const outcome = saveTransactionVoucher(
        bucket.txVouchers,
        draft,
        bucket.openingStockByKey,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          txVouchers: outcome.vouchers,
        })),
        {
          kind: 'saveTxVoucher',
          payload: {
            financialYear: cur.activeFinancialYear,
            voucher: outcome.voucher,
          },
        },
      );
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
      const cur = workingSnapshotRef.current;
      const bucket = getActiveBucket(cur);
      const outcome = deleteTransactionVoucher(
        bucket.txVouchers,
        id,
        kind,
        bucket.openingStockByKey,
      );
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          txVouchers: outcome.vouchers,
        })),
        id
          ? {
            kind: 'deleteTxVoucher',
            payload: {
              financialYear: cur.activeFinancialYear,
              id,
              txKind: kind,
            },
          }
          : undefined,
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveCashBank = useCallback(
    async (draft: SaveCashBankDraftInput): Promise<SaveCashBankOutcome> => {
      const cur = workingSnapshotRef.current;
      const dateCheck = validateDateInActiveFinancialYear(
        draft.date,
        cur.activeFinancialYear,
      );
      if (!dateCheck.ok) return dateCheck;
      const bucket = getActiveBucket(cur);
      const outcome = saveCashBankVoucher(bucket.cashBankVouchers, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          cashBankVouchers: outcome.vouchers,
        })),
        {
          kind: 'saveCashBank',
          payload: {
            financialYear: cur.activeFinancialYear,
            voucher: outcome.voucher,
          },
        },
      );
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
      const cur = workingSnapshotRef.current;
      const bucket = getActiveBucket(cur);
      const outcome = deleteCashBankVoucher(bucket.cashBankVouchers, id, kind);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          cashBankVouchers: outcome.vouchers,
        })),
        id
          ? {
            kind: 'deleteCashBank',
            payload: {
              financialYear: cur.activeFinancialYear,
              id,
            },
          }
          : undefined,
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveJv = useCallback(
    async (draft: SaveJvDraftInput): Promise<SaveJvOutcome> => {
      const cur = workingSnapshotRef.current;
      const dateCheck = validateDateInActiveFinancialYear(
        draft.date,
        cur.activeFinancialYear,
      );
      if (!dateCheck.ok) return dateCheck;
      const bucket = getActiveBucket(cur);
      const outcome = saveJvVoucher(bucket.jvVouchers, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          jvVouchers: outcome.vouchers,
        })),
        {
          kind: 'saveJv',
          payload: {
            financialYear: cur.activeFinancialYear,
            voucher: outcome.voucher,
          },
        },
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const deleteJv = useCallback(
    async (id: string | null): Promise<DeleteJvOutcome> => {
      const cur = workingSnapshotRef.current;
      const bucket = getActiveBucket(cur);
      const outcome = deleteJvVoucher(bucket.jvVouchers, id);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          jvVouchers: outcome.vouchers,
        })),
        id
          ? {
            kind: 'deleteJv',
            payload: {
              financialYear: cur.activeFinancialYear,
              id,
            },
          }
          : undefined,
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const saveUchlak = useCallback(
    async (draft: SaveUchlakDraftInput): Promise<SaveUchlakOutcome> => {
      const cur = workingSnapshotRef.current;
      const dateCheck = validateDateInActiveFinancialYear(
        draft.date,
        cur.activeFinancialYear,
      );
      if (!dateCheck.ok) return dateCheck;
      const bucket = getActiveBucket(cur);
      const outcome = saveUchlakVoucher(bucket.uchlakVouchers, draft);
      if (!outcome.ok) return outcome;
      const res = await commitNextSnapshot(
        withUpdatedActiveBucket(cur, (b) => ({
          ...b,
          uchlakVouchers: outcome.vouchers,
        })),
        {
          kind: 'saveUchlak',
          payload: {
            financialYear: cur.activeFinancialYear,
            voucher: outcome.voucher,
          },
        },
      );
      if (!res.ok) return { ok: false, error: res.error };
      return outcome;
    },
    [commitNextSnapshot],
  );

  const switchFinancialYear = useCallback(
    async (year: number): Promise<{ ok: true } | { ok: false; error: string }> => {
      const cur = workingSnapshotRef.current;
      const targetBucket = cur.financialYears[String(year)];
      if (!targetBucket) {
        return { ok: false, error: `Financial year ${year} does not exist.` };
      }
      const nextSnap: PersistedAkhataSnapshotV1 = {
        ...cur,
        activeFinancialYear: year,
        vouchers: targetBucket.vouchers,
        txVouchers: targetBucket.txVouchers,
        cashBankVouchers: targetBucket.cashBankVouchers,
        jvVouchers: targetBucket.jvVouchers,
        uchlakVouchers: targetBucket.uchlakVouchers,
      };
      const res = await commitNextSnapshot(nextSnap, {
        kind: 'switchFinancialYear',
        payload: { year },
      });
      if (!res.ok) return { ok: false, error: res.error };
      const nextRange = getDefaultRangeForFinancialYear(year);
      setDateRange(nextRange);
      setBalancesDateRange(nextRange);
      return { ok: true };
    },
    [commitNextSnapshot],
  );

  const createNewFinancialYear = useCallback(async (): Promise<
    { ok: true; year: number; created: boolean } | { ok: false; error: string }
  > => {
    const cur = workingSnapshotRef.current;
    const hasAnyYear = Object.keys(cur.financialYears).length > 0;
    const nextYear = hasAnyYear
      ? cur.activeFinancialYear + 1
      : getFinancialYearStartForDate(getLocalTodayCalendarDay());
    const key = String(nextYear);
    const alreadyExists = Boolean(cur.financialYears[key]);
    const targetBucket = alreadyExists
      ? cloneFinancialYearBucket(cur.financialYears[key])
      : createEmptyFinancialYearBucket(nextYear);

    const nextSnap: PersistedAkhataSnapshotV1 = {
      ...cur,
      activeFinancialYear: nextYear,
      financialYears: {
        ...cur.financialYears,
        [key]: targetBucket,
      },
      vouchers: targetBucket.vouchers,
      txVouchers: targetBucket.txVouchers,
      cashBankVouchers: targetBucket.cashBankVouchers,
      jvVouchers: targetBucket.jvVouchers,
      uchlakVouchers: targetBucket.uchlakVouchers,
    };
    const res = await commitNextSnapshot(nextSnap, {
      kind: 'createFinancialYear',
      payload: { year: nextYear },
    });
    if (!res.ok) return { ok: false, error: res.error };
    const nextRange = getDefaultRangeForFinancialYear(nextYear);
    setDateRange(nextRange);
    setBalancesDateRange(nextRange);
    return { ok: true, year: nextYear, created: !alreadyExists };
  }, [commitNextSnapshot]);

  const transferBalancesFromPreviousYear = useCallback(
    async (
      sourceYear: number,
      destYear: number,
    ): Promise<{ ok: true; alreadyCompleted: boolean } | { ok: false; error: string }> => {
      const cur = workingSnapshotRef.current;
      const sourceBucket = cur.financialYears[String(sourceYear)];
      const destBucket = cur.financialYears[String(destYear)];
      if (!sourceBucket || !destBucket) {
        return { ok: false, error: 'Source or destination financial year not found.' };
      }
      if (destBucket.completedTransfers.balancesFromYear === sourceYear) {
        return { ok: true, alreadyCompleted: true };
      }
      const closing = computeYearClosingBalances(cur.accounts, sourceBucket);
      if (!closing.ok) return closing;

      const updatedDest: FinancialYearBucket = {
        ...cloneFinancialYearBucket(destBucket),
        openingBalancesByAccountId: closing.closingBalancesByAccountId,
        completedTransfers: {
          ...destBucket.completedTransfers,
          balancesFromYear: sourceYear,
        },
      };
      const nextSnap: PersistedAkhataSnapshotV1 = {
        ...cur,
        financialYears: {
          ...cur.financialYears,
          [String(destYear)]: updatedDest,
        },
      };
      const res = await commitNextSnapshot(nextSnap, {
        kind: 'transferBalances',
        payload: {
          sourceYear,
          destYear,
          openingBalancesByAccountId: closing.closingBalancesByAccountId,
        },
      });
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, alreadyCompleted: false };
    },
    [commitNextSnapshot],
  );

  const transferStockFromPreviousYear = useCallback(
    async (
      sourceYear: number,
      destYear: number,
    ): Promise<{ ok: true; alreadyCompleted: boolean } | { ok: false; error: string }> => {
      const cur = workingSnapshotRef.current;
      const sourceBucket = cur.financialYears[String(sourceYear)];
      const destBucket = cur.financialYears[String(destYear)];
      if (!sourceBucket || !destBucket) {
        return { ok: false, error: 'Source or destination financial year not found.' };
      }
      if (destBucket.completedTransfers.stockFromYear === sourceYear) {
        return { ok: true, alreadyCompleted: true };
      }
      const transferredStock = transferStockInventoryForBucket(sourceBucket);
      const updatedDest: FinancialYearBucket = {
        ...cloneFinancialYearBucket(destBucket),
        openingStockByKey: transferredStock,
        completedTransfers: {
          ...destBucket.completedTransfers,
          stockFromYear: sourceYear,
        },
      };
      const nextSnap: PersistedAkhataSnapshotV1 = {
        ...cur,
        financialYears: {
          ...cur.financialYears,
          [String(destYear)]: updatedDest,
        },
      };
      const res = await commitNextSnapshot(nextSnap, {
        kind: 'transferStock',
        payload: { sourceYear, destYear },
      });
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, alreadyCompleted: false };
    },
    [commitNextSnapshot],
  );

  const getDeleteFinancialYearInfo = useCallback(
    (targetYear: number) =>
      buildDeleteYearPreview(workingSnapshotRef.current.financialYears, targetYear),
    [],
  );

  const deleteFinancialYear = useCallback(
    async (
      targetYear: number,
    ): Promise<{ ok: true; nextActiveYear: number } | { ok: false; error: string }> => {
      const cur = workingSnapshotRef.current;
      const previewRes = buildDeleteYearPreview(cur.financialYears, targetYear);
      if (!previewRes.ok) return previewRes;

      const currentCalendarYear = getFinancialYearStartForDate(getLocalTodayCalendarDay());
      const nextYears: Record<string, FinancialYearBucket> = {};
      for (const [k, b] of Object.entries(cur.financialYears)) {
        if (b.startYear !== targetYear) {
          nextYears[k] = cloneFinancialYearBucket(b);
        }
      }

      if (!nextYears[String(currentCalendarYear)]) {
        const remainingKeys = Object.keys(nextYears)
          .map((k) => Number.parseInt(k, 10))
          .sort((a, b) => a - b);
        if (remainingKeys.length === 0) {
          nextYears[String(currentCalendarYear)] =
            createEmptyFinancialYearBucket(currentCalendarYear);
        }
      }

      const nextActiveYear =
        cur.activeFinancialYear === targetYear
          ? nextYears[String(currentCalendarYear)]
            ? currentCalendarYear
            : Number(Object.keys(nextYears).sort()[0])
          : cur.activeFinancialYear;

      const nextActiveBucket =
        nextYears[String(nextActiveYear)] ??
        createEmptyFinancialYearBucket(nextActiveYear);

      const nextSnap: PersistedAkhataSnapshotV1 = {
        ...cur,
        activeFinancialYear: nextActiveYear,
        financialYears: nextYears,
        vouchers: nextActiveBucket.vouchers,
        txVouchers: nextActiveBucket.txVouchers,
        cashBankVouchers: nextActiveBucket.cashBankVouchers,
        jvVouchers: nextActiveBucket.jvVouchers,
        uchlakVouchers: nextActiveBucket.uchlakVouchers,
      };
      const res = await commitNextSnapshot(nextSnap, {
        kind: 'deleteFinancialYear',
        payload: { targetYear },
      });
      if (!res.ok) return { ok: false, error: res.error };

      if (cur.activeFinancialYear === targetYear) {
        const nextRange = getDefaultRangeForFinancialYear(nextActiveYear);
        setDateRange(nextRange);
        setBalancesDateRange(nextRange);
      }
      return { ok: true, nextActiveYear };
    },
    [commitNextSnapshot],
  );

  const activeServerUrl = useMemo(
    () => getActiveProfileUrl(connectionProfiles),
    [connectionProfiles],
  );

  const switchConnectionProfile = useCallback(
    async (
      profile: ConnectionProfileId,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const current = connectionProfilesRef.current;
      const next: ConnectionProfilesState = {
        ...current,
        activeProfile: profile,
      };
      realtimeSubRef.current?.close();
      realtimeSubRef.current = null;
      await saveConnectionProfiles(next);
      connectionProfilesRef.current = next;
      setConnectionProfiles(next);

      const nextUrl = getActiveProfileUrl(next);
      const existingSession =
        authSessionRef.current ??
        (await loadAuthSessionForProfile(profile, nextUrl));
      const nextSession =
        existingSession && nextUrl
          ? { ...existingSession, serverUrl: nextUrl }
          : existingSession;
      if (nextSession) {
        await saveAuthSessionForProfile(profile, nextUrl, nextSession);
      }
      authSessionRef.current = nextSession;
      setAuthSession(nextSession);

      await openScopedStoreAndRealtime(next, nextSession);
      return { ok: true };
    },
    [openScopedStoreAndRealtime],
  );

  const updateConnectionProfileUrl = useCallback(
    async (
      profile: ConnectionProfileId,
      url: string,
    ): Promise<{ ok: true; url: string } | { ok: false; error: string }> => {
      const checked = validateProfileUrl(profile, url);
      if (!checked.ok) return checked;

      const current = connectionProfilesRef.current;
      const next: ConnectionProfilesState =
        profile === 'local'
          ? { ...current, localUrl: checked.url }
          : { ...current, officeUrl: checked.url };

      await saveConnectionProfiles(next);
      connectionProfilesRef.current = next;
      setConnectionProfiles(next);

      if (current.activeProfile === profile) {
        realtimeSubRef.current?.close();
        realtimeSubRef.current = null;
        const existingSession =
          authSessionRef.current ??
          (await loadAuthSessionForProfile(profile, checked.url));
        const nextSession = existingSession
          ? { ...existingSession, serverUrl: checked.url }
          : null;
        if (nextSession) {
          await saveAuthSessionForProfile(profile, checked.url, nextSession);
        }
        authSessionRef.current = nextSession;
        setAuthSession(nextSession);
        await openScopedStoreAndRealtime(next, nextSession);
      }

      return { ok: true, url: checked.url };
    },
    [openScopedStoreAndRealtime],
  );

  const testProfileConnection = useCallback(
    async (profile: ConnectionProfileId, url: string) =>
      testServerConnection(profile, url),
    [],
  );

  const signInToBusiness = useCallback(
    async (input: {
      mode: 'register' | 'login';
      businessId: string;
      businessName?: string;
      username: string;
      password: string;
      role?: 'owner' | 'staff';
    }): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> => {
      const profiles = connectionProfilesRef.current;
      const serverUrl = getActiveProfileUrl(profiles);
      const validated = validateProfileUrl(profiles.activeProfile, serverUrl);
      if (!validated.ok) return validated;

      const res = await registerOrLoginBusiness({
        ...input,
        serverUrl: validated.url,
      });
      if (!res.ok) return res;

      await saveAuthSessionForProfile(
        profiles.activeProfile,
        validated.url,
        res.session,
      );
      authSessionRef.current = res.session;
      setAuthSession(res.session);
      setAmcStatus(res.session.amc ?? null);
      setIsReconnecting(false);

      await openScopedStoreAndRealtime(profiles, res.session, {
        initialCleanIfUnseeded: true,
      });
      return res;
    },
    [openScopedStoreAndRealtime],
  );

  const signOutBusiness = useCallback(async () => {
    const session = authSessionRef.current;
    const store = storeRef.current;
    const activeUrl = getActiveProfileUrl(connectionProfilesRef.current);
    if (session) {
      await logoutServerSession(session);
    }
    if (store) {
      // Clear local cached business data on explicit sign out
      await store.persistSnapshot(createCleanBusinessSnapshot({ serverUrl: activeUrl }));
    }
    await clearSignedOutState();
  }, [clearSignedOutState]);

  const redeemAmcLicenseKey = useCallback(
    async (
      key: string,
    ): Promise<{ ok: true; amc: AmcStatusSummary } | { ok: false; error: string }> => {
      const session = authSessionRef.current;
      if (!session) {
        return { ok: false, error: 'Sign in first.' };
      }
      const res = await redeemAmcKey(session, key);
      if (!res.ok) return res;
      setAmcStatus(res.amc);
      const updatedSession = { ...session, amc: res.amc };
      authSessionRef.current = updatedSession;
      setAuthSession(updatedSession);
      await saveAuthSessionForProfile(
        connectionProfilesRef.current.activeProfile,
        getActiveProfileUrl(connectionProfilesRef.current),
        updatedSession,
      );
      if (res.amc.isActive) {
        await runSyncCycle(updatedSession);
      }
      return res;
    },
    [runSyncCycle],
  );

  const listSessions = useCallback(async () => {
    const session = authSessionRef.current;
    if (!session) return { ok: false as const, error: 'Not signed in.' };
    return listActiveSessions(session);
  }, []);

  const revokeSession = useCallback(async (sessionId: string) => {
    const session = authSessionRef.current;
    if (!session) return { ok: false as const, error: 'Not signed in.' };
    const res = await revokeBusinessSession(session, sessionId);
    if (res.ok && session.sessionId === sessionId) {
      await clearSignedOutState();
    }
    return res;
  }, [clearSignedOutState]);

  const changeLoginPassword = useCallback(
    async (input: {
      currentPassword: string;
      newPassword: string;
    }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
      const session = authSessionRef.current;
      if (!session) return { ok: false, error: 'Sign in required.' };
      return changeLoginPasswordOnServer(session, input);
    },
    [],
  );

  const ownerResetUserPassword = useCallback(
    async (input: {
      targetUsername: string;
      newPassword: string;
    }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
      const session = authSessionRef.current;
      if (!session) return { ok: false, error: 'Sign in required.' };
      return ownerResetUserPasswordOnServer(session, input);
    },
    [],
  );

  const verifyExportAccess = useCallback(async (): Promise<
    { ok: true } | { ok: false; error: string }
  > => {
    const session = authSessionRef.current;
    if (!session) return { ok: false, error: 'Sign in required.' };
    const res = await verifyExportWithServer(session);
    if (!res.ok) {
      if (res.authExpired) {
        await clearSignedOutState();
      } else if (res.amcExpired && res.amc) {
        setAmcStatus(res.amc);
      }
      return { ok: false, error: res.error };
    }
    setAmcStatus(res.amc);
    return { ok: true };
  }, [clearSignedOutState]);

  const syncNow = useCallback(async () => {
    return runSyncCycle();
  }, [runSyncCycle]);

  const getBusinessCounts = useCallback(() => {
    const cur = workingSnapshotRef.current;
    const totalVouchers = Object.values(cur.financialYears).reduce(
      (sum, b) =>
        sum +
        b.vouchers.length +
        b.txVouchers.length +
        b.cashBankVouchers.length +
        b.jvVouchers.length +
        b.uchlakVouchers.length,
      0,
    );
    return {
      accounts: cur.accounts.length,
      products: cur.products.length,
      employees: cur.employees.length,
      financialYears: Object.keys(cur.financialYears).length,
      vouchers: totalVouchers,
    };
  }, []);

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
      activeFinancialYear,
      financialYears,
      openingStockByKey,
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
      switchFinancialYear,
      createNewFinancialYear,
      transferBalancesFromPreviousYear,
      transferStockFromPreviousYear,
      getDeleteFinancialYearInfo,
      deleteFinancialYear,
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
      connectionProfiles,
      activeServerUrl,
      authReady,
      authSession,
      amcStatus,
      isReconnecting,
      syncStatus,
      syncError,
      pendingMutationCount,
      switchConnectionProfile,
      updateConnectionProfileUrl,
      testProfileConnection,
      signInToBusiness,
      signOutBusiness,
      syncNow,
      getBusinessCounts,
      redeemAmcLicenseKey,
      listSessions,
      revokeSession,
      verifyExportAccess,
      changeLoginPassword,
      ownerResetUserPassword,
    }),
    [
      isStorageReady,
      activeFinancialYear,
      financialYears,
      openingStockByKey,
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
      switchFinancialYear,
      createNewFinancialYear,
      transferBalancesFromPreviousYear,
      transferStockFromPreviousYear,
      getDeleteFinancialYearInfo,
      deleteFinancialYear,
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
      connectionProfiles,
      activeServerUrl,
      authReady,
      authSession,
      amcStatus,
      isReconnecting,
      syncStatus,
      syncError,
      pendingMutationCount,
      switchConnectionProfile,
      updateConnectionProfileUrl,
      testProfileConnection,
      signInToBusiness,
      signOutBusiness,
      syncNow,
      getBusinessCounts,
      redeemAmcLicenseKey,
      listSessions,
      revokeSession,
      verifyExportAccess,
      changeLoginPassword,
      ownerResetUserPassword,
    ],
  );

  return (
    <LedgerStateContext.Provider value={value}>
      {authReady && isStorageReady ? (
        children
      ) : (
        <View style={styles.loadingScreen}>
          <AkhataLogo size={88} />
          <Text style={styles.loadingText}>Restoring session...</Text>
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
