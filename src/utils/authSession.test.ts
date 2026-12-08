import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeJwtPayload,
  getJwtExpirationMs,
  isSessionTokenExpiringSoon,
  resolveValidAccessToken,
  fetchWithAutoTokenRefresh,
} from './authSession.ts';

function makeSignedLookingJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

test('decodeJwtPayload and getJwtExpirationMs parse valid JWT timestamps accurately', () => {
  const expSec = 1_800_000_000;
  const token = makeSignedLookingJwt({ sub: 'user-123', exp: expSec, role: 'authenticated' });
  const payload = decodeJwtPayload(token);
  assert.equal(payload?.sub, 'user-123');
  assert.equal(getJwtExpirationMs(token), expSec * 1000);
  assert.equal(decodeJwtPayload('not-a-jwt'), null);
  assert.equal(getJwtExpirationMs('not-a-jwt'), null);
});

test('isSessionTokenExpiringSoon detects expired, near-expiry, and fresh tokens', () => {
  const nowMs = 1_700_000_000_000;
  const expiredToken = makeSignedLookingJwt({ exp: Math.floor((nowMs - 10_000) / 1000) });
  const nearExpiryToken = makeSignedLookingJwt({ exp: Math.floor((nowMs + 30_000) / 1000) });
  const freshToken = makeSignedLookingJwt({ exp: Math.floor((nowMs + 600_000) / 1000) });

  assert.equal(isSessionTokenExpiringSoon({ accessToken: expiredToken, nowMs }), true);
  assert.equal(isSessionTokenExpiringSoon({ accessToken: nearExpiryToken, nowMs }), true);
  assert.equal(isSessionTokenExpiringSoon({ accessToken: freshToken, nowMs }), false);
  assert.equal(isSessionTokenExpiringSoon({ accessToken: '', nowMs }), true);
});

test('resolveValidAccessToken proactively refreshes expired token and avoids refreshing fresh token', async () => {
  const nowMs = 1_700_000_000_000;
  const freshToken = makeSignedLookingJwt({ exp: Math.floor((nowMs + 600_000) / 1000) });
  const expiredToken = makeSignedLookingJwt({ exp: Math.floor((nowMs - 30_000) / 1000) });
  const refreshedToken = makeSignedLookingJwt({ exp: Math.floor((nowMs + 3600_000) / 1000) });

  let refreshCalls = 0;
  const freshResult = await resolveValidAccessToken(
    {
      getSession: async () => ({ accessToken: freshToken }),
      refreshSession: async () => {
        refreshCalls += 1;
        return { accessToken: refreshedToken };
      },
    },
    { nowMs }
  );
  assert.equal(freshResult.ok, true);
  assert.equal(freshResult.accessToken, freshToken);
  assert.equal(freshResult.refreshed, false);
  assert.equal(refreshCalls, 0);

  const refreshedResult = await resolveValidAccessToken(
    {
      getSession: async () => ({ accessToken: expiredToken }),
      refreshSession: async () => {
        refreshCalls += 1;
        return { accessToken: refreshedToken };
      },
    },
    { nowMs }
  );
  assert.equal(refreshedResult.ok, true);
  assert.equal(refreshedResult.accessToken, refreshedToken);
  assert.equal(refreshedResult.refreshed, true);
  assert.equal(refreshCalls, 1);
});

test('fetchWithAutoTokenRefresh retries once with refreshed token after HTTP 401', async () => {
  const seenTokens: string[] = [];
  let forceRefreshRequested = false;

  const result = await fetchWithAutoTokenRefresh({
    getAccessToken: async (forceRefresh) => {
      if (forceRefresh) {
        forceRefreshRequested = true;
        return { ok: true, accessToken: 'fresh-token-2', refreshed: true };
      }
      return { ok: true, accessToken: 'stale-token-1', refreshed: false };
    },
    executeRequest: async (token) => {
      seenTokens.push(token);
      if (token === 'stale-token-1') {
        return new Response(JSON.stringify({ ok: false, error: 'Unauthorized: Invalid or expired Supabase access token.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true, userId: 'staff-uuid-1' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  assert.equal(forceRefreshRequested, true);
  assert.equal(result.retried, true);
  assert.deepEqual(seenTokens, ['stale-token-1', 'fresh-token-2']);
  assert.equal(result.response?.status, 201);
});

test('fetchWithAutoTokenRefresh returns requiresReauth error if refresh fails after 401', async () => {
  const result = await fetchWithAutoTokenRefresh({
    getAccessToken: async (forceRefresh) => {
      if (forceRefresh) {
        return {
          ok: false,
          refreshed: false,
          requiresReauth: true,
          error: 'Session expired. Please sign in again.',
        };
      }
      return { ok: true, accessToken: 'stale-token-1', refreshed: false };
    },
    executeRequest: async () =>
      new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401 }),
  });

  assert.equal(result.retried, false);
  assert.equal(result.requiresReauth, true);
  assert.match(result.tokenError || '', /expired/i);
});
