import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ConnectionProfileId,
  ProfileStorageBackend,
} from './connectionProfiles';
import type { AmcStatusSummary, AuthSession } from './syncClient';

const AUTH_SESSION_STORAGE_KEY = 'akhata.auth.session.v4';
const SECURE_STORE_KEY = 'akhata_auth_session_v4';

interface StoredWebMetadata {
  sessionId?: string;
  businessId: string;
  businessName: string;
  username: string;
  role: 'owner' | 'staff';
  serverUrl: string;
  amc?: AmcStatusSummary | null;
}

function isBrowserWebRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    navigator.product !== 'ReactNative'
  );
}

declare const require: ((id: string) => unknown) | undefined;

async function getNativeSecureStore(): Promise<{
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
} | null> {
  if (isBrowserWebRuntime()) return null;
  try {
    if (typeof require !== 'function') return null;
    const mod = require('expo-secure-store') as {
      getItemAsync?: (key: string) => Promise<string | null>;
      setItemAsync?: (key: string, value: string) => Promise<void>;
      deleteItemAsync?: (key: string) => Promise<void>;
    };
    if (mod?.getItemAsync && mod?.setItemAsync && mod?.deleteItemAsync) {
      return {
        getItemAsync: mod.getItemAsync,
        setItemAsync: mod.setItemAsync,
        deleteItemAsync: mod.deleteItemAsync,
      };
    }
  } catch {
    // Not in Expo native runtime (e.g. Node unit tests)
  }
  return null;
}

/**
 * Loads the remembered session for the active client:
 * - On Web: returns non-secret display metadata only (the secret token lives strictly in the server's HttpOnly cookie).
 * - On Android/iOS: reads the token & metadata from platform SecureStore.
 * - Never stores or returns passwords.
 */
export async function loadAuthSessionForProfile(
  _profile: ConnectionProfileId,
  serverUrl: string,
  backend?: ProfileStorageBackend,
): Promise<AuthSession | null> {
  try {
    let raw: string | null = null;
    if (backend) {
      raw = await backend.getItem(AUTH_SESSION_STORAGE_KEY);
    } else if (!isBrowserWebRuntime()) {
      const secureStore = await getNativeSecureStore();
      raw = secureStore
        ? await secureStore.getItemAsync(SECURE_STORE_KEY)
        : await AsyncStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    } else {
      raw = await AsyncStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    }

    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      !parsed ||
      typeof parsed.businessId !== 'string' ||
      typeof parsed.username !== 'string'
    ) {
      return null;
    }
    const activeUrl = serverUrl.trim().replace(/\/+$/, '');
    return {
      sessionId: parsed.sessionId,
      token: isBrowserWebRuntime() ? '' : typeof parsed.token === 'string' ? parsed.token : '',
      businessId: parsed.businessId,
      businessName: parsed.businessName ?? parsed.businessId,
      username: parsed.username,
      role: parsed.role === 'staff' ? 'staff' : 'owner',
      serverUrl: activeUrl || parsed.serverUrl || '',
      amc: parsed.amc ?? null,
    };
  } catch {
    return null;
  }
}

export async function saveAuthSessionForProfile(
  _profile: ConnectionProfileId,
  serverUrl: string,
  session: AuthSession | null,
  backend?: ProfileStorageBackend,
): Promise<void> {
  if (!session) {
    if (backend) {
      await backend.setItem(AUTH_SESSION_STORAGE_KEY, '');
      return;
    }
    if (!isBrowserWebRuntime()) {
      const secureStore = await getNativeSecureStore();
      if (secureStore) {
        await secureStore.deleteItemAsync(SECURE_STORE_KEY);
        return;
      }
    }
    await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, '');
    return;
  }

  const activeUrl = serverUrl.trim().replace(/\/+$/, '');
  const resolvedUrl = activeUrl || session.serverUrl;

  if (backend) {
    const toSave: AuthSession = {
      ...session,
      serverUrl: resolvedUrl,
    };
    await backend.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(toSave));
    return;
  }

  if (isBrowserWebRuntime()) {
    // On Web, never persist the secret token in AsyncStorage/localStorage;
    // the browser holds the HttpOnly cookie. Store only non-secret identity metadata.
    const meta: StoredWebMetadata = {
      sessionId: session.sessionId,
      businessId: session.businessId,
      businessName: session.businessName,
      username: session.username,
      role: session.role,
      serverUrl: resolvedUrl,
      amc: session.amc ?? null,
    };
    await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(meta));
    return;
  }

  const secureStore = await getNativeSecureStore();
  const payload = JSON.stringify({
    sessionId: session.sessionId,
    token: session.token,
    businessId: session.businessId,
    businessName: session.businessName,
    username: session.username,
    role: session.role,
    serverUrl: resolvedUrl,
    amc: session.amc ?? null,
  });
  if (secureStore) {
    await secureStore.setItemAsync(SECURE_STORE_KEY, payload);
  } else {
    await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, payload);
  }
}
