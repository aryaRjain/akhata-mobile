import {
  type PersistedAkhataSnapshotV1,
  cloneSnapshot,
  createCleanBusinessSnapshot,
} from './storage';
import type { PendingSyncMutation, SyncStatus } from './types';

export interface AmcStatusSummary {
  status: 'unactivated' | 'active' | 'expired';
  isActive: boolean;
  expiresAt: string | null;
  activatedAt: string | null;
  lastRenewedAt: string | null;
  serverTime: string;
}

export interface AuthSession {
  sessionId?: string;
  token: string;
  businessId: string;
  businessName: string;
  username: string;
  role: 'owner' | 'staff';
  serverUrl: string;
  amc?: AmcStatusSummary | null;
}

export interface ActiveSessionInfo {
  sessionId: string;
  username: string;
  role: 'owner' | 'staff';
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

export interface ServerBusinessState {
  businessId: string;
  businessName: string;
  dataGeneration: number;
  serverSeq: number;
  activeFinancialYear: number | null;
  financialYears: PersistedAkhataSnapshotV1['financialYears'];
  accounts: PersistedAkhataSnapshotV1['accounts'];
  employees: PersistedAkhataSnapshotV1['employees'];
  products: PersistedAkhataSnapshotV1['products'];
  appSettings: PersistedAkhataSnapshotV1['appSettings'];
  vouchers: PersistedAkhataSnapshotV1['vouchers'];
  txVouchers: PersistedAkhataSnapshotV1['txVouchers'];
  cashBankVouchers: PersistedAkhataSnapshotV1['cashBankVouchers'];
  jvVouchers: PersistedAkhataSnapshotV1['jvVouchers'];
  uchlakVouchers: PersistedAkhataSnapshotV1['uchlakVouchers'];
}

function buildAuthHeaders(
  session: AuthSession,
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (session.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  return headers;
}

export function applyServerStateToSnapshot(
  localSnap: PersistedAkhataSnapshotV1,
  serverState: ServerBusinessState,
): PersistedAkhataSnapshotV1 {
  const clean = createCleanBusinessSnapshot({
    dataGeneration: serverState.dataGeneration,
    serverUrl: localSnap.appSettings.serverUrl,
  });
  return cloneSnapshot({
    ...clean,
    dataGeneration: serverState.dataGeneration,
    serverSeq: serverState.serverSeq,
    pendingMutations: [],
    activeFinancialYear:
      serverState.activeFinancialYear ?? clean.activeFinancialYear,
    financialYearsMigrated: true,
    financialYears: serverState.financialYears ?? {},
    accounts: serverState.accounts ?? [],
    employees: serverState.employees ?? [],
    products: serverState.products ?? [],
    appSettings: {
      ...serverState.appSettings,
      serverUrl:
        localSnap.appSettings.serverUrl || serverState.appSettings.serverUrl,
    },
    vouchers: serverState.vouchers ?? [],
    txVouchers: serverState.txVouchers ?? [],
    cashBankVouchers: serverState.cashBankVouchers ?? [],
    jvVouchers: serverState.jvVouchers ?? [],
    uchlakVouchers: serverState.uchlakVouchers ?? [],
  });
}

export function createMutationId(): string {
  return `mut-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function registerOrLoginBusiness(input: {
  mode: 'register' | 'login';
  serverUrl: string;
  businessId: string;
  businessName?: string;
  username: string;
  password: string;
  role?: 'owner' | 'staff';
  deviceLabel?: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  const baseUrl = input.serverUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return { ok: false, error: 'Please enter a Server URL / IP first.' };
  }
  const endpoint =
    input.mode === 'register'
      ? `${baseUrl}/api/auth/register`
      : `${baseUrl}/api/auth/login`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessId: input.businessId,
        businessName: input.businessName,
        username: input.username,
        password: input.password,
        role: input.role ?? 'owner',
        deviceLabel: input.deviceLabel,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      sessionId?: string;
      token?: string;
      businessId?: string;
      businessName?: string;
      username?: string;
      role?: 'owner' | 'staff';
      amc?: AmcStatusSummary;
    };
    if (!res.ok || !data.ok || !data.token || !data.businessId || !data.username) {
      return { ok: false, error: data.error ?? `Auth failed (${res.status})` };
    }
    return {
      ok: true,
      session: {
        sessionId: data.sessionId,
        token: data.token,
        businessId: data.businessId,
        businessName: data.businessName ?? data.businessId,
        username: data.username,
        role: data.role ?? 'owner',
        serverUrl: baseUrl,
        amc: data.amc ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach sync server.',
    };
  }
}

export async function restoreServerSession(
  serverUrl: string,
  token?: string,
): Promise<
  | { ok: true; session: AuthSession }
  | { ok: false; unauthorized: boolean; networkError: boolean; error: string }
> {
  const baseUrl = serverUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return {
      ok: false,
      unauthorized: true,
      networkError: false,
      error: 'Server address not configured.',
    };
  }
  try {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      sessionId?: string;
      businessId?: string;
      businessName?: string;
      username?: string;
      role?: 'owner' | 'staff';
      amc?: AmcStatusSummary;
    };
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      return {
        ok: false,
        unauthorized: true,
        networkError: false,
        error: data.error ?? 'Session expired or revoked.',
      };
    }
    if (!res.ok || !data.ok || !data.businessId || !data.username) {
      return {
        ok: false,
        unauthorized: false,
        networkError: true,
        error: data.error ?? `Unable to verify session (${res.status})`,
      };
    }
    return {
      ok: true,
      session: {
        sessionId: data.sessionId,
        token: token ?? '',
        businessId: data.businessId,
        businessName: data.businessName ?? data.businessId,
        username: data.username,
        role: data.role === 'staff' ? 'staff' : 'owner',
        serverUrl: baseUrl,
        amc: data.amc ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      unauthorized: false,
      networkError: true,
      error: err instanceof Error ? err.message : 'Server unreachable.',
    };
  }
}

export async function logoutServerSession(session: AuthSession): Promise<void> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
  } catch {
    // Best-effort server revocation if offline
  }
}

export async function listActiveSessions(
  session: AuthSession,
): Promise<{ ok: true; sessions: ActiveSessionInfo[] } | { ok: false; error: string }> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/auth/sessions`, {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(session),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      sessions?: ActiveSessionInfo[];
    };
    if (!res.ok || !data.ok || !Array.isArray(data.sessions)) {
      return { ok: false, error: data.error ?? `Failed to load sessions (${res.status})` };
    }
    return { ok: true, sessions: data.sessions };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach server.',
    };
  }
}

export async function revokeBusinessSession(
  session: AuthSession,
  sessionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/auth/sessions/revoke`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ sessionId }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error ?? `Revoke failed (${res.status})` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach server.',
    };
  }
}

export async function redeemAmcKey(
  session: AuthSession,
  key: string,
): Promise<{ ok: true; amc: AmcStatusSummary } | { ok: false; error: string }> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/amc/redeem`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ key }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      amc?: AmcStatusSummary;
    };
    if (!res.ok || !data.ok || !data.amc) {
      return { ok: false, error: data.error ?? `AMC activation failed (${res.status})` };
    }
    return { ok: true, amc: data.amc };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach server.',
    };
  }
}

export async function changeLoginPasswordOnServer(
  session: AuthSession,
  input: { currentPassword: string; newPassword: string },
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? `Password update failed (${res.status})`,
      };
    }
    return {
      ok: true,
      message: data.message ?? 'Password updated successfully.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach server.',
    };
  }
}

export async function ownerResetUserPasswordOnServer(
  session: AuthSession,
  input: { targetUsername: string; newPassword: string },
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/auth/reset-user-password`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        targetUsername: input.targetUsername,
        newPassword: input.newPassword,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? `Password reset failed (${res.status})`,
      };
    }
    return {
      ok: true,
      message: data.message ?? 'Password reset successfully.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach server.',
    };
  }
}

export async function verifyExportWithServer(
  session: AuthSession,
): Promise<
  | { ok: true; amc: AmcStatusSummary }
  | { ok: false; authExpired?: boolean; amcExpired?: boolean; amc?: AmcStatusSummary; error: string }
> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/reports/export`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      code?: string;
      error?: string;
      amc?: AmcStatusSummary;
    };
    if (res.status === 401) {
      return { ok: false, authExpired: true, error: data.error ?? 'Authentication required.' };
    }
    if (res.status === 403 && data.code === 'AMC_EXPIRED') {
      return {
        ok: false,
        amcExpired: true,
        amc: data.amc,
        error: data.error ?? 'Annual AMC has expired.',
      };
    }
    if (!res.ok || !data.ok || !data.amc) {
      return { ok: false, error: data.error ?? `Export check failed (${res.status})` };
    }
    return { ok: true, amc: data.amc };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Server unreachable.',
    };
  }
}

export interface SyncRunOutcome {
  status: SyncStatus;
  snapshot: PersistedAkhataSnapshotV1;
  error: string | null;
  authExpired?: boolean;
  amcExpired?: boolean;
  amc?: AmcStatusSummary | null;
}

export async function pullRemoteBusinessState(
  session: AuthSession,
  currentSnap: PersistedAkhataSnapshotV1,
): Promise<
  | { ok: true; snapshot: PersistedAkhataSnapshotV1; resetDetected: boolean; amc?: AmcStatusSummary | null }
  | {
      ok: false;
      error: string;
      authExpired?: boolean;
      amcExpired?: boolean;
      amc?: AmcStatusSummary | null;
      networkError?: boolean;
    }
> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/sync/state`, {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(session),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      code?: string;
      error?: string;
      amc?: AmcStatusSummary;
      state?: ServerBusinessState;
    };
    if (res.status === 401) {
      return {
        ok: false,
        authExpired: true,
        error: data.error ?? 'Session expired or revoked.',
      };
    }
    if (res.status === 403 && data.code === 'AMC_EXPIRED') {
      return {
        ok: false,
        amcExpired: true,
        amc: data.amc ?? null,
        error: data.error ?? 'Annual AMC has expired.',
      };
    }
    if (!res.ok || !data.ok || !data.state) {
      return { ok: false, error: data.error ?? `Sync pull failed (${res.status})` };
    }
    const resetDetected = data.state.dataGeneration > currentSnap.dataGeneration;
    const nextSnap = applyServerStateToSnapshot(currentSnap, data.state);
    if (!resetDetected && currentSnap.pendingMutations.length > 0) {
      nextSnap.pendingMutations = currentSnap.pendingMutations.map((m) => ({ ...m }));
    }
    return { ok: true, snapshot: nextSnap, resetDetected, amc: data.amc ?? null };
  } catch (err) {
    return {
      ok: false,
      networkError: true,
      error: err instanceof Error ? err.message : 'Network unavailable.',
    };
  }
}

export async function flushPendingMutationsToServer(
  session: AuthSession,
  currentSnap: PersistedAkhataSnapshotV1,
): Promise<SyncRunOutcome> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  let workingSnap = cloneSnapshot(currentSnap);
  const queue: PendingSyncMutation[] = [...workingSnap.pendingMutations];

  while (queue.length > 0) {
    const item = queue[0];
    try {
      const res = await fetch(`${baseUrl}/api/sync/mutate`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          mutationId: item.mutationId,
          baseGeneration: item.baseGeneration,
          kind: item.kind,
          payload: item.payload,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
        amc?: AmcStatusSummary;
        state?: ServerBusinessState;
      };

      if (res.status === 401) {
        return {
          status: 'needs-attention',
          snapshot: workingSnap,
          authExpired: true,
          error: data.error ?? 'Session expired or revoked.',
        };
      }

      if (res.status === 403 && data.code === 'AMC_EXPIRED') {
        return {
          status: 'needs-attention',
          snapshot: workingSnap,
          amcExpired: true,
          amc: data.amc ?? null,
          error: data.error ?? 'Annual AMC has expired.',
        };
      }

      if (res.status === 409 && data.code === 'RESET_GENERATION_MISMATCH') {
        workingSnap.pendingMutations = [];
        const pulled = await pullRemoteBusinessState(session, workingSnap);
        const finalSnap = pulled.ok
          ? { ...pulled.snapshot, pendingMutations: [] }
          : createCleanBusinessSnapshot({ serverUrl: workingSnap.appSettings.serverUrl });
        return {
          status: 'needs-attention',
          snapshot: finalSnap,
          error:
            data.error ??
            'Business data was reset by the owner. Offline edits made before the reset were discarded.',
        };
      }

      if (!res.ok || !data.ok) {
        queue.shift();
        workingSnap.pendingMutations = queue;
        const pulled = await pullRemoteBusinessState(session, workingSnap);
        return {
          status: 'needs-attention',
          snapshot: pulled.ok ? pulled.snapshot : workingSnap,
          error: data.error ?? `Sync conflict (${res.status}).`,
        };
      }

      queue.shift();
      if (data.state) {
        workingSnap = applyServerStateToSnapshot(workingSnap, data.state);
      }
      workingSnap.pendingMutations = [...queue];
    } catch (err) {
      return {
        status: 'pending',
        snapshot: workingSnap,
        error: err instanceof Error ? err.message : 'Offline: changes queued for sync.',
      };
    }
  }

  const pulled = await pullRemoteBusinessState(session, workingSnap);
  if (!pulled.ok) {
    return {
      status: workingSnap.pendingMutations.length > 0 ? 'pending' : 'offline',
      snapshot: workingSnap,
      authExpired: pulled.authExpired,
      amcExpired: pulled.amcExpired,
      amc: pulled.amc,
      error: pulled.error,
    };
  }
  return {
    status: pulled.resetDetected ? 'needs-attention' : 'synced',
    snapshot: pulled.snapshot,
    amc: pulled.amc,
    error: pulled.resetDetected ? 'Business data was reset by the owner.' : null,
  };
}

export async function resetBusinessOnServer(
  session: AuthSession,
  currentSnap: PersistedAkhataSnapshotV1,
): Promise<{ ok: true; snapshot: PersistedAkhataSnapshotV1 } | { ok: false; error: string }> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/business/reset`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(session, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      state?: ServerBusinessState;
    };
    if (!res.ok || !data.ok || !data.state) {
      return { ok: false, error: data.error ?? `Reset failed (${res.status})` };
    }
    return {
      ok: true,
      snapshot: applyServerStateToSnapshot(currentSnap, data.state),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach sync server for reset.',
    };
  }
}

export interface RealtimeSubscription {
  close: () => void;
}

export interface RealtimeUpdateEvent {
  event: 'state-updated' | 'amc-updated' | 'connected';
  serverSeq?: number;
  dataGeneration?: number;
  reset?: boolean;
  amc?: AmcStatusSummary;
}

/**
 * Subscribes to server-sent real-time updates (`state-updated` and `amc-updated`)
 * for the active business. Uses EventSource (withCredentials) on Web and streaming
 * fetch with AbortController on native/Node runtimes.
 */
export function subscribeToRealtimeUpdates(
  session: AuthSession,
  onEvent: (ev: RealtimeUpdateEvent) => void,
): RealtimeSubscription {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  const eventsUrl = session.token
    ? `${baseUrl}/api/sync/events?token=${encodeURIComponent(session.token)}`
    : `${baseUrl}/api/sync/events`;
  let closed = false;

  const EventSourceCtor = (
    globalThis as unknown as {
      EventSource?: new (
        url: string,
        init?: { withCredentials?: boolean },
      ) => {
        addEventListener: (
          type: string,
          cb: (ev: { data?: string }) => void,
        ) => void;
        close: () => void;
      };
    }
  ).EventSource;

  if (typeof EventSourceCtor === 'function') {
    const es = new EventSourceCtor(eventsUrl, { withCredentials: true });
    for (const evtName of ['connected', 'state-updated', 'amc-updated'] as const) {
      es.addEventListener(evtName, (ev) => {
        if (closed) return;
        try {
          const parsed = ev.data ? JSON.parse(ev.data) : {};
          onEvent({ event: evtName, ...parsed });
        } catch {
          onEvent({ event: evtName });
        }
      });
    }
    return {
      close: () => {
        closed = true;
        es.close();
      },
    };
  }

  const controller = new AbortController();
  (async () => {
    try {
      const res = await fetch(eventsUrl, {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(session, { Accept: 'text/event-stream' }),
        signal: controller.signal,
      });
      const reader = res.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          const chunk = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          const eventLine = chunk.split('\n').find((l) => l.startsWith('event:'));
          const dataLine = chunk.split('\n').find((l) => l.startsWith('data:'));
          const eventName = eventLine?.slice(6).trim();
          if (
            eventName === 'connected' ||
            eventName === 'state-updated' ||
            eventName === 'amc-updated'
          ) {
            try {
              const parsed = dataLine ? JSON.parse(dataLine.slice(5).trim()) : {};
              onEvent({ event: eventName, ...parsed });
            } catch {
              onEvent({ event: eventName });
            }
          }
          sepIdx = buffer.indexOf('\n\n');
        }
      }
    } catch {
      // Aborted or disconnected
    }
  })();

  return {
    close: () => {
      closed = true;
      controller.abort();
    },
  };
}

export interface BackupStatusView {
  enabled: boolean;
  folderId: string;
  driveFileId: string;
  driveFileName: string;
  publicKey: string;
  dummyTestPassedAt: string | null;
  scheduleTimeIst: string;
  timezone: string;
  keepVersions: number;
  retentionDays: number;
  lastRunAt: string | null;
  lastSnapshotAt: string | null;
  lastSuccessAt: string | null;
  lastRunId: string | null;
  lastChecksumSha256: string | null;
  lastError: string | null;
  lastErrorCode: string | null;
  nextRunAt: string | null;
  isRunning: boolean;
  pendingRetryCount: number;
  warnings: string[];
}

export async function fetchBackupStatus(
  session: AuthSession,
): Promise<{ ok: true; backup: BackupStatusView } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${session.serverUrl}/api/backup/status`, {
      headers: buildAuthHeaders(session),
      credentials: 'include',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      backup?: BackupStatusView;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.backup) {
      return { ok: false, error: data.error ?? `Unable to load backup status (${res.status}).` };
    }
    return { ok: true, backup: data.backup };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to reach server.' };
  }
}

export async function updateBackupConfig(
  session: AuthSession,
  patch: Partial<{
    enabled: boolean;
    folderId: string;
    publicKey: string;
    scheduleTimeIst: string;
    keepVersions: number;
    retentionDays: number;
  }>,
): Promise<{ ok: true; backup: BackupStatusView } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${session.serverUrl}/api/backup/config`, {
      method: 'POST',
      headers: { ...buildAuthHeaders(session), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      backup?: BackupStatusView;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.backup) {
      return { ok: false, error: data.error ?? `Unable to update backup settings (${res.status}).` };
    }
    return { ok: true, backup: data.backup };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to reach server.' };
  }
}

export async function triggerBackupNow(
  session: AuthSession,
): Promise<
  | { ok: true; backup: BackupStatusView; runId?: string }
  | { ok: false; error: string; backup?: BackupStatusView }
> {
  try {
    const res = await fetch(`${session.serverUrl}/api/backup/run`, {
      method: 'POST',
      headers: buildAuthHeaders(session),
      credentials: 'include',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      backup?: BackupStatusView;
      runId?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.backup) {
      return {
        ok: false,
        error: data.error ?? `Backup failed (${res.status}).`,
        backup: data.backup,
      };
    }
    return { ok: true, backup: data.backup, runId: data.runId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to reach server.' };
  }
}

export async function requestBackupKeyTest(
  session: AuthSession,
  publicKey?: string,
): Promise<
  | { ok: true; fileName: string; encryptedBase64: string }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch(`${session.serverUrl}/api/backup/test-key`, {
      method: 'POST',
      headers: { ...buildAuthHeaders(session), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(publicKey ? { publicKey } : {}),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      fileName?: string;
      encryptedBase64?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.encryptedBase64) {
      return { ok: false, error: data.error ?? `Key test failed (${res.status}).` };
    }
    return {
      ok: true,
      fileName: data.fileName ?? 'Archives-key-test.age',
      encryptedBase64: data.encryptedBase64,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to reach server.' };
  }
}

export async function checkServerSyncSeq(
  session: AuthSession,
): Promise<
  | { ok: true; serverSeq: number; dataGeneration: number }
  | { ok: false; unsupported?: boolean; authExpired?: boolean }
> {
  const baseUrl = session.serverUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/sync/seq`, {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(session),
    });
    if (res.status === 404) {
      return { ok: false, unsupported: true };
    }
    if (res.status === 401) {
      return { ok: false, authExpired: true };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      serverSeq?: number;
      dataGeneration?: number;
    };
    if (!res.ok || !data.ok || typeof data.serverSeq !== 'number') {
      return { ok: false };
    }
    return {
      ok: true,
      serverSeq: data.serverSeq,
      dataGeneration: typeof data.dataGeneration === 'number' ? data.dataGeneration : 1,
    };
  } catch {
    return { ok: false };
  }
}

export async function confirmBackupKeyTest(
  session: AuthSession,
  nonce: string,
): Promise<{ ok: true; backup: BackupStatusView } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${session.serverUrl}/api/backup/confirm-key-test`, {
      method: 'POST',
      headers: { ...buildAuthHeaders(session), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ nonce }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      backup?: BackupStatusView;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.backup) {
      return { ok: false, error: data.error ?? `Verification failed (${res.status}).` };
    }
    return { ok: true, backup: data.backup };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to reach server.' };
  }
}
