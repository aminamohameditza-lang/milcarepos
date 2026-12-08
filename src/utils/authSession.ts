export interface AuthSessionSnapshot {
  accessToken?: string | null;
  expiresAtSec?: number | null;
  userId?: string | null;
}

export interface AuthSessionAdapter {
  getSession: () => Promise<AuthSessionSnapshot | null>;
  refreshSession: () => Promise<AuthSessionSnapshot | null>;
}

export interface AccessTokenResolution {
  ok: boolean;
  accessToken?: string;
  refreshed: boolean;
  requiresReauth?: boolean;
  error?: string;
}

export const DEFAULT_TOKEN_EXPIRY_BUFFER_MS = 90_000;

function decodeBase64UrlToUtf8(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder().decode(bytes);
    }
    return binary;
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function decodeJwtPayload(token: string | undefined | null): Record<string, unknown> | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length < 2) return null;
  try {
    const jsonStr = decodeBase64UrlToUtf8(parts[1]);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function getJwtExpirationMs(token: string | undefined | null): number | null {
  const payload = decodeJwtPayload(token);
  if (!payload) return null;
  const exp = payload.exp;
  if (typeof exp === 'number' && Number.isFinite(exp) && exp > 0) {
    return exp * 1000;
  }
  return null;
}

export function isSessionTokenExpiringSoon(params: {
  accessToken?: string | null;
  expiresAtSec?: number | null;
  nowMs?: number;
  bufferMs?: number;
}): boolean {
  const token = (params.accessToken || '').trim();
  if (!token) return true;

  const nowMs = params.nowMs ?? Date.now();
  const bufferMs = params.bufferMs ?? DEFAULT_TOKEN_EXPIRY_BUFFER_MS;

  const jwtExpMs = getJwtExpirationMs(token);
  if (jwtExpMs !== null) {
    return jwtExpMs <= nowMs + bufferMs;
  }

  if (typeof params.expiresAtSec === 'number' && Number.isFinite(params.expiresAtSec) && params.expiresAtSec > 0) {
    return params.expiresAtSec * 1000 <= nowMs + bufferMs;
  }

  // If token is opaque/unparseable and no expiresAt is available, consider it invalid/stale
  return true;
}

export async function resolveValidAccessToken(
  adapter: AuthSessionAdapter,
  options?: {
    forceRefresh?: boolean;
    bufferMs?: number;
    nowMs?: number;
  }
): Promise<AccessTokenResolution> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const bufferMs = options?.bufferMs ?? DEFAULT_TOKEN_EXPIRY_BUFFER_MS;
  const nowMs = options?.nowMs ?? Date.now();

  if (forceRefresh) {
    try {
      const refreshed = await adapter.refreshSession();
      const refreshedToken = (refreshed?.accessToken || '').trim();
      if (refreshedToken) {
        return {
          ok: true,
          accessToken: refreshedToken,
          refreshed: true,
        };
      }
    } catch (err) {
      return {
        ok: false,
        refreshed: false,
        requiresReauth: true,
        error:
          err instanceof Error
            ? `Unable to refresh your Supabase session (${err.message}). Please sign in again.`
            : 'Unable to refresh your Supabase session. Please sign in again.',
      };
    }

    return {
      ok: false,
      refreshed: false,
      requiresReauth: true,
      error: 'Your administrator session has expired. Please sign in again to continue.',
    };
  }

  let current: AuthSessionSnapshot | null = null;
  try {
    current = await adapter.getSession();
  } catch {
    current = null;
  }

  const currentToken = (current?.accessToken || '').trim();
  const needsRefresh = isSessionTokenExpiringSoon({
    accessToken: currentToken,
    expiresAtSec: current?.expiresAtSec,
    nowMs,
    bufferMs,
  });

  if (!needsRefresh && currentToken) {
    return {
      ok: true,
      accessToken: currentToken,
      refreshed: false,
    };
  }

  let refreshErrorMessage = '';
  try {
    const refreshed = await adapter.refreshSession();
    const refreshedToken = (refreshed?.accessToken || '').trim();
    if (refreshedToken) {
      return {
        ok: true,
        accessToken: refreshedToken,
        refreshed: true,
      };
    }
  } catch (err) {
    refreshErrorMessage = err instanceof Error ? err.message : '';
  }

  // If JWT wasn't strictly expired (only within buffer), still avoid failing when refresh transiently failed
  if (currentToken) {
    const expMs = getJwtExpirationMs(currentToken) ?? (current?.expiresAtSec ? current.expiresAtSec * 1000 : null);
    if (expMs !== null && expMs > nowMs + 5_000) {
      return {
        ok: true,
        accessToken: currentToken,
        refreshed: false,
      };
    }
  }

  return {
    ok: false,
    refreshed: false,
    requiresReauth: true,
    error: refreshErrorMessage
      ? `Your administrator session could not be refreshed (${refreshErrorMessage}). Please sign in again.`
      : 'Your administrator session token is missing or expired. Please sign in again.',
  };
}

export async function fetchWithAutoTokenRefresh(params: {
  getAccessToken: (forceRefresh?: boolean) => Promise<AccessTokenResolution>;
  executeRequest: (accessToken: string) => Promise<Response>;
}): Promise<{ response?: Response; tokenError?: string; requiresReauth?: boolean; retried: boolean }> {
  const initial = await params.getAccessToken(false);
  if (!initial.ok || !initial.accessToken) {
    return {
      tokenError: initial.error || 'Missing valid administrator session token.',
      requiresReauth: initial.requiresReauth,
      retried: false,
    };
  }

  const firstResponse = await params.executeRequest(initial.accessToken);
  if (firstResponse.status !== 401) {
    return { response: firstResponse, retried: false };
  }

  const refreshed = await params.getAccessToken(true);
  if (!refreshed.ok || !refreshed.accessToken) {
    return {
      response: firstResponse,
      tokenError:
        refreshed.error ||
        'Your administrator session expired (HTTP 401). Please sign in again.',
      requiresReauth: true,
      retried: false,
    };
  }

  const retryResponse = await params.executeRequest(refreshed.accessToken);
  return {
    response: retryResponse,
    retried: true,
  };
}
