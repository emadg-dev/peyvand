import { useCallback, useEffect, useRef, useState } from 'react';
import { DRIVE_APPDATA_SCOPE, type AuthSession } from '../types';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const SESSION_STORAGE_KEY = 'peyvand_gis_session_v1';
const EVER_SIGNED_IN_KEY = 'peyvand_has_signed_in_v1';
const CLIENT_ID_STORAGE_KEY = 'peyvand_google_client_id_v1';
const EXPIRY_BUFFER_MS = 30_000;

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleGisWindow extends Window {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: GoogleTokenResponse) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => GoogleTokenClient;
        revoke: (token: string, done?: () => void) => void;
      };
    };
  };
}

function loadStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.accessToken || typeof parsed.expiresAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function persistSession(session: AuthSession | null): void {
  try {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      localStorage.setItem(EVER_SIGNED_IN_KEY, '1');
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing)
  }
}

function loadHasEverSignedIn(): boolean {
  try {
    return localStorage.getItem(EVER_SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

function loadStoredClientId(): string {
  try {
    return (localStorage.getItem(CLIENT_ID_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

function formatGisErrorMessage(error?: string, description?: string): string {
  const code = (error ?? '').toLowerCase();
  const desc = description ? ` (${description})` : '';
  if (code === 'access_denied') {
    return 'دسترسی به حساب گوگل رد شد. لطفاً در پنجره ورود اجازه دسترسی drive.appdata را تأیید کنید.';
  }
  if (code === 'invalid_client') {
    return `شناسه کلاینت گوگل نامعتبر است${desc}. مقدار OAuth Client ID را در تنظیمات بررسی کنید.`;
  }
  if (code === 'redirect_uri_mismatch' || code === 'origin_mismatch') {
    return `آدرس این سایت (${window.location.origin}) در فهرست Authorized JavaScript origins در Google Cloud Console ثبت نشده است.`;
  }
  if (description) {
    return `ورود به گوگل ناموفق بود: ${description}`;
  }
  if (error) {
    return `ورود به گوگل ناموفق بود (${error}).`;
  }
  return 'ورود با گوگل لغو یا ناموفق بود.';
}

let gisLoadPromise: Promise<void> | null = null;

function ensureGisScriptLoaded(): Promise<void> {
  const win = window as GoogleGisWindow;
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('بارگذاری اسکریپت Google Identity Services ناموفق بود.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('بارگذاری سرویس ورود گوگل ناموفق بود. اتصال اینترنت یا مسدودکننده تبلیغات را بررسی کنید.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export type ClientIdSource = 'local' | 'env' | 'none';

export interface UseGoogleAuthResult {
  clientId: string;
  clientIdSource: ClientIdSource;
  envClientId: string;
  isConfigured: boolean;
  isScriptReady: boolean;
  isAuthenticated: boolean;
  isExpired: boolean;
  isAuthorizing: boolean;
  hasEverSignedIn: boolean;
  expiresAt: number | null;
  authError: string | null;
  getAccessToken: () => string | null;
  signIn: (promptMode?: '' | 'consent' | 'select_account') => void;
  saveClientId: (nextClientId: string) => void;
  clearClientId: () => void;
  markExpired: () => void;
  signOut: () => void;
  clearAuthError: () => void;
}

export function useGoogleAuth(): UseGoogleAuthResult {
  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
  const [storedClientId, setStoredClientId] = useState<string>(() => loadStoredClientId());

  const clientId = storedClientId || envClientId;
  const clientIdSource: ClientIdSource = storedClientId
    ? 'local'
    : envClientId
      ? 'env'
      : 'none';
  const isConfigured = clientId.length > 0;

  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const [hasEverSignedIn, setHasEverSignedIn] = useState<boolean>(() => loadHasEverSignedIn());
  const [isScriptReady, setIsScriptReady] = useState(false);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [isManuallyExpired, setIsManuallyExpired] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const tokenClientRef = useRef<GoogleTokenClient | null>(null);
  const initializedForClientIdRef = useRef<string>('');
  const sessionRef = useRef<AuthSession | null>(session);
  sessionRef.current = session;

  const isTokenValid =
    session !== null && !isManuallyExpired && session.expiresAt - EXPIRY_BUFFER_MS > Date.now();
  const isExpired =
    !isTokenValid && (isManuallyExpired || session !== null || hasEverSignedIn);

  // Build a GIS TokenClient bound to a specific client ID
  const buildTokenClient = useCallback((targetClientId: string): GoogleTokenClient | null => {
    const win = window as GoogleGisWindow;
    if (!win.google?.accounts?.oauth2 || !targetClientId) return null;

    const client = win.google.accounts.oauth2.initTokenClient({
      client_id: targetClientId,
      scope: DRIVE_APPDATA_SCOPE,
      callback: (resp: GoogleTokenResponse) => {
        setIsAuthorizing(false);
        if (resp.error || !resp.access_token) {
          setAuthError(formatGisErrorMessage(resp.error, resp.error_description));
          return;
        }
        const expiresInSec = Number(resp.expires_in ?? 3600);
        const nextSession: AuthSession = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        };
        persistSession(nextSession);
        setSession(nextSession);
        setHasEverSignedIn(true);
        setIsManuallyExpired(false);
        setAuthError(null);
      },
      error_callback: (err) => {
        setIsAuthorizing(false);
        if (err?.type === 'popup_closed') {
          setAuthError('پنجره ورود گوگل پیش از تکمیل بسته شد.');
          return;
        }
        if (err?.type === 'popup_failed_to_open') {
          setAuthError('مرورگر پنجره ورود گوگل را مسدود کرد. لطفاً باز شدن پنجره (Popup) را برای این سایت مجاز کنید.');
          return;
        }
        setAuthError(
          err?.message
            ? `خطا در احراز هویت گوگل: ${err.message}`
            : 'خطا در پنجره احراز هویت گوگل. دوباره تلاش کنید.'
        );
      },
    });
    tokenClientRef.current = client;
    initializedForClientIdRef.current = targetClientId;
    return client;
  }, []);

  // Schedule automatic expiry flip when expiresAt passes
  useEffect(() => {
    if (!session || isManuallyExpired) return;
    const msLeft = session.expiresAt - EXPIRY_BUFFER_MS - Date.now();
    if (msLeft <= 0) {
      setIsManuallyExpired(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsManuallyExpired(true);
      setTick((t) => t + 1);
    }, Math.min(msLeft, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [session, isManuallyExpired]);

  // Eagerly load Google Identity Services script so Connect click can invoke requestAccessToken synchronously
  useEffect(() => {
    let active = true;
    ensureGisScriptLoaded()
      .then(() => {
        if (!active) return;
        setIsScriptReady(true);
        if (clientId) {
          buildTokenClient(clientId);
        } else {
          tokenClientRef.current = null;
          initializedForClientIdRef.current = '';
        }
      })
      .catch((err) => {
        if (!active) return;
        setIsScriptReady(false);
        if (clientId) {
          setAuthError(err instanceof Error ? err.message : 'خطا در بارگذاری ورود گوگل.');
        }
      });

    return () => {
      active = false;
    };
  }, [buildTokenClient, clientId]);

  const getAccessToken = useCallback((): string | null => {
    const current = sessionRef.current;
    if (!current || isManuallyExpired) return null;
    if (current.expiresAt - EXPIRY_BUFFER_MS <= Date.now()) {
      return null;
    }
    return current.accessToken;
  }, [isManuallyExpired]);

  /**
   * Calls GIS requestAccessToken synchronously from the user click handler
   * to avoid browser popup blocking (including iOS Safari).
   */
  const signIn = useCallback(
    (promptMode: '' | 'consent' | 'select_account' = '') => {
      if (!clientId) {
        setAuthError('ابتدا شناسه کلاینت گوگل (OAuth Client ID) را در تنظیمات وارد و ذخیره کنید.');
        return;
      }

      let client = tokenClientRef.current;
      if (!client || initializedForClientIdRef.current !== clientId) {
        client = buildTokenClient(clientId);
      }

      if (!client) {
        setAuthError('سرویس Google Identity Services هنوز بارگذاری نشده است. اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
        return;
      }

      setAuthError(null);
      setIsAuthorizing(true);
      try {
        client.requestAccessToken({ prompt: promptMode });
      } catch (err) {
        setIsAuthorizing(false);
        setAuthError(
          err instanceof Error
            ? `باز کردن پنجره ورود گوگل ممکن نشد: ${err.message}`
            : 'باز کردن پنجره ورود گوگل ممکن نشد.'
        );
      }
    },
    [buildTokenClient, clientId]
  );

  const revokeCurrentToken = useCallback(() => {
    const currentToken = sessionRef.current?.accessToken;
    const win = window as GoogleGisWindow;
    if (currentToken && win.google?.accounts?.oauth2?.revoke) {
      try {
        win.google.accounts.oauth2.revoke(currentToken, () => {
          // Revoked
        });
      } catch {
        // Ignore revoke failures when offline or expired
      }
    }
  }, []);

  const signOut = useCallback(() => {
    revokeCurrentToken();
    persistSession(null);
    try {
      localStorage.removeItem(EVER_SIGNED_IN_KEY);
    } catch {
      // Ignore
    }
    setSession(null);
    setHasEverSignedIn(false);
    setIsManuallyExpired(false);
    setAuthError(null);
  }, [revokeCurrentToken]);

  const saveClientId = useCallback(
    (nextRaw: string) => {
      const cleaned = nextRaw.trim();
      const previousEffective = storedClientId || envClientId;

      try {
        if (cleaned) {
          localStorage.setItem(CLIENT_ID_STORAGE_KEY, cleaned);
        } else {
          localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
        }
      } catch {
        setAuthError('ذخیره شناسه کلاینت در حافظه مرورگر (localStorage) ناموفق بود.');
        return;
      }

      setStoredClientId(cleaned);
      setAuthError(null);

      // If switching to a different Client ID, disconnect the old session cleanly
      const nextEffective = cleaned || envClientId;
      if (previousEffective !== nextEffective) {
        if (sessionRef.current) {
          revokeCurrentToken();
          persistSession(null);
          setSession(null);
          setIsManuallyExpired(false);
        }
        tokenClientRef.current = null;
        initializedForClientIdRef.current = '';
        if (nextEffective) {
          buildTokenClient(nextEffective);
        }
      }
    },
    [buildTokenClient, envClientId, revokeCurrentToken, storedClientId]
  );

  const clearClientId = useCallback(() => {
    saveClientId('');
  }, [saveClientId]);

  const markExpired = useCallback(() => {
    setIsManuallyExpired(true);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return {
    clientId,
    clientIdSource,
    envClientId,
    isConfigured,
    isScriptReady,
    isAuthenticated: isTokenValid,
    isExpired,
    isAuthorizing,
    hasEverSignedIn,
    expiresAt: session?.expiresAt ?? null,
    authError,
    getAccessToken,
    signIn,
    saveClientId,
    clearClientId,
    markExpired,
    signOut,
    clearAuthError,
  };
}
