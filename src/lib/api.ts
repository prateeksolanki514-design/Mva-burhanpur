import { clearStaticSession, handleStaticPortalRequest } from './staticPortalBackend';

const TOKEN_KEY = 'mva_auth_token';
let inMemoryAuthToken: string | null = null;
const inMemoryPrefs = new Map<string, string>();
let staticBackendConfirmed = false;

const API_BASE = (() => {
  try {
    const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL;
    return raw ? raw.trim().replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
})();

export function safeStorageGet(key: string): string | null {
  if (typeof window === 'undefined') return inMemoryPrefs.get(key) ?? null;
  try {
    const v = window.localStorage.getItem(key);
    if (v !== null) return v;
  } catch {
    // localStorage may be blocked in restricted third-party iframes
  }
  try {
    const v = window.sessionStorage.getItem(key);
    if (v !== null) return v;
  } catch {
    // sessionStorage may also be restricted
  }
  return inMemoryPrefs.get(key) ?? null;
}

export function safeStorageSet(key: string, value: string): void {
  inMemoryPrefs.set(key, value);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage restrictions
  }
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // ignore storage restrictions
  }
}

export function safeStorageRemove(key: string): void {
  inMemoryPrefs.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function getAuthToken(): string | null {
  if (inMemoryAuthToken) return inMemoryAuthToken;
  const persisted = safeStorageGet(TOKEN_KEY);
  if (persisted) {
    inMemoryAuthToken = persisted;
  }
  return inMemoryAuthToken;
}

export function setAuthToken(token: string): void {
  inMemoryAuthToken = token;
  safeStorageSet(TOKEN_KEY, token);
}

export function clearAuthToken(): void {
  inMemoryAuthToken = null;
  safeStorageRemove(TOKEN_KEY);
  clearStaticSession();
}

export function resolveApiUrl(input: RequestInfo | URL): RequestInfo | URL {
  if (typeof input === 'string' && API_BASE && input.startsWith('/')) {
    return `${API_BASE}${input}`;
  }
  return input;
}

export async function safeReadJson<T = Record<string, any>>(
  res: Response
): Promise<{ ok: boolean; data: T | null; isHtmlOrNonJson: boolean }> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text().catch(() => '');
  if (!text) {
    return { ok: res.ok, data: null, isHtmlOrNonJson: false };
  }
  try {
    const parsed = JSON.parse(text) as T;
    return { ok: res.ok, data: parsed, isHtmlOrNonJson: false };
  } catch {
    const looksHtml =
      contentType.includes('text/html') || /^\s*</.test(text);
    return { ok: res.ok, data: null, isHtmlOrNonJson: looksHtml };
  }
}

function isStaticFallbackCandidate(input: RequestInfo | URL): input is string {
  return typeof input === 'string' && input.startsWith('/api/');
}

async function isMissingBackendResponse(res: Response, path: string): Promise<boolean> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json') || contentType.includes('text/csv')) {
    return false;
  }
  if (contentType.includes('text/html')) {
    return true;
  }
  if (res.status === 404 || res.status === 405 || res.status === 501 || res.status === 502 || res.status === 503) {
    return true;
  }
  if (res.ok && path !== '/api/admin/students/export') {
    try {
      const sample = (await res.clone().text()).trimStart();
      if (sample.startsWith('<')) return true;
    } catch {
      // ignore clone errors
    }
  }
  return false;
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const target = resolveApiUrl(input);
  const token = getAuthToken();
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const canFallback = isStaticFallbackCandidate(input);
  if (canFallback && (staticBackendConfirmed || token?.startsWith('static.'))) {
    staticBackendConfirmed = true;
    return handleStaticPortalRequest(input, init, headers);
  }

  try {
    const res = await globalThis.fetch(target, {
      credentials: init?.credentials ?? 'include',
      ...init,
      headers,
    });
    if (canFallback && (await isMissingBackendResponse(res, input))) {
      staticBackendConfirmed = true;
      return handleStaticPortalRequest(input, init, headers);
    }
    return res;
  } catch (err) {
    if (canFallback && !API_BASE) {
      staticBackendConfirmed = true;
      return handleStaticPortalRequest(input, init, headers);
    }
    throw err;
  }
}
