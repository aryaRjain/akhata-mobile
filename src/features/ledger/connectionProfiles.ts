import AsyncStorage from '@react-native-async-storage/async-storage';

export type ConnectionProfileId = 'local' | 'office';

export interface ConnectionProfilesState {
  activeProfile: ConnectionProfileId;
  localUrl: string;
  officeUrl: string;
}

const CONNECTION_PROFILES_STORAGE_KEY = 'akhata.connection.profiles.v1';

export const DEFAULT_LOCAL_TESTING_URL = 'http://localhost:4000';

/**
 * Returns the default Office Server URL:
 * When running on Web over HTTPS (e.g. served by the office backend),
 * defaults to the same HTTPS origin; otherwise blank until configured.
 */
export function getDefaultOfficeServerUrl(
  webLocation?: { protocol: string; origin: string } | null,
): string {
  const loc =
    webLocation !== undefined
      ? webLocation
      : typeof window !== 'undefined' && window.location
        ? { protocol: window.location.protocol, origin: window.location.origin }
        : null;
  if (loc && loc.protocol === 'https:' && loc.origin && loc.origin !== 'null') {
    return loc.origin.replace(/\/+$/, '');
  }
  return '';
}

export function createDefaultConnectionProfiles(
  webLocation?: { protocol: string; origin: string } | null,
): ConnectionProfilesState {
  return {
    activeProfile: 'local',
    localUrl: DEFAULT_LOCAL_TESTING_URL,
    officeUrl: getDefaultOfficeServerUrl(webLocation),
  };
}

export function isLoopbackOrPrivateLanHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const [a, b, c, d] = ipv4.slice(1).map((n) => Number.parseInt(n, 10));
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return false;
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function validateProfileUrl(
  profile: ConnectionProfileId,
  rawUrl: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      error:
        profile === 'office'
          ? 'Enter the Office Server HTTPS address (e.g. https://office.example.com or https://<static-ip>).'
          : 'Enter the Local Testing URL (e.g. http://localhost:4000 or http://192.168.1.50:4000).',
    };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed);
  const candidate = hasScheme
    ? trimmed
    : profile === 'office'
      ? `https://${trimmed}`
      : `http://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      error: 'Invalid server URL format.',
    };
  }

  if (!parsed.hostname) {
    return { ok: false, error: 'Server URL must include a hostname or IP address.' };
  }

  if (profile === 'office') {
    if (parsed.protocol !== 'https:') {
      return {
        ok: false,
        error:
          'Office Server requires HTTPS (https://...) with certificate verification enabled.',
      };
    }
  } else {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Local Testing URL must use http:// or https://.' };
    }
    if (parsed.protocol === 'http:' && !isLoopbackOrPrivateLanHost(parsed.hostname)) {
      return {
        ok: false,
        error:
          'Plain HTTP in Local Testing is only permitted for localhost, 127.0.0.1, or private LAN IPs (10.x, 172.16-31.x, 192.168.x).',
      };
    }
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

export function getActiveProfileUrl(state: ConnectionProfilesState): string {
  return state.activeProfile === 'office' ? state.officeUrl : state.localUrl;
}

export function getScopedStoreKey(
  _profile: ConnectionProfileId,
  _serverUrl: string,
  businessId: string | null,
): string {
  if (!businessId || !businessId.trim()) {
    return 'akhata.store.v3::offline';
  }
  const normBiz = businessId.trim().toLowerCase();
  return `akhata.store.v3::biz::${encodeURIComponent(normBiz)}`;
}

export interface ProfileStorageBackend {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

function isExpoWebDevUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    return (host === 'localhost' || host === '127.0.0.1') && u.port === '8081';
  } catch {
    return false;
  }
}

export async function loadConnectionProfiles(
  backend: ProfileStorageBackend = AsyncStorage,
): Promise<ConnectionProfilesState> {
  const defaults = createDefaultConnectionProfiles();
  try {
    const raw = await backend.getItem(CONNECTION_PROFILES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ConnectionProfilesState>;
    const rawLocal =
      typeof parsed.localUrl === 'string' && parsed.localUrl.trim()
        ? parsed.localUrl.trim()
        : defaults.localUrl;
    const migratedFromWebPort = isExpoWebDevUrl(rawLocal);
    const resolved: ConnectionProfilesState = {
      activeProfile: parsed.activeProfile === 'office' ? 'office' : 'local',
      localUrl: migratedFromWebPort ? defaults.localUrl : rawLocal,
      officeUrl:
        typeof parsed.officeUrl === 'string' && parsed.officeUrl.trim()
          ? parsed.officeUrl.trim()
          : defaults.officeUrl,
    };
    if (migratedFromWebPort) {
      await backend.setItem(CONNECTION_PROFILES_STORAGE_KEY, JSON.stringify(resolved));
    }
    return resolved;
  } catch {
    return defaults;
  }
}

export async function saveConnectionProfiles(
  state: ConnectionProfilesState,
  backend: ProfileStorageBackend = AsyncStorage,
): Promise<void> {
  await backend.setItem(CONNECTION_PROFILES_STORAGE_KEY, JSON.stringify(state));
}

export async function testServerConnection(
  profile: ConnectionProfileId,
  rawUrl: string,
): Promise<{ ok: true; url: string; latencyMs: number } | { ok: false; error: string }> {
  const validated = validateProfileUrl(profile, rawUrl);
  if (!validated.ok) return validated;

  const start = Date.now();
  try {
    const res = await fetch(`${validated.url}/api/health`, { method: 'GET' });
    const data = (await res.json()) as { ok?: boolean };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: `Server responded with status ${res.status}.`,
      };
    }
    return {
      ok: true,
      url: validated.url,
      latencyMs: Math.max(1, Date.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Connection failed: ${err.message}`
          : 'Unable to reach server.',
    };
  }
}
