import test from 'node:test';
import assert from 'node:assert/strict';
import createStaffHandler from '../../api/staff/create.ts';
import updateStaffHandler from '../../api/staff/update.ts';
import deactivateStaffHandler from '../../api/staff/deactivate.ts';
import resetPasswordHandler from '../../api/staff/reset-password.ts';
import deleteStaffHandler from '../../api/staff/delete.ts';
import { extractBearerToken, isValidUuid } from '../../api/_lib/supabaseAdmin.ts';
import { validateDeleteStaffPayload } from './staffAuthBackend.ts';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = undefined;
  let ended = false;

  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      ended = true;
      return res;
    },
    end() {
      ended = true;
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => body,
    getHeaders: () => headers,
    isEnded: () => ended,
  };

  return res;
}

test('isValidUuid, extractBearerToken, and validateDeleteStaffPayload handle valid and invalid inputs accurately', () => {
  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidUuid('u-1'), false);
  assert.equal(isValidUuid(''), false);
  assert.equal(isValidUuid(null), false);

  assert.equal(extractBearerToken({ authorization: 'Bearer abc.def.ghi' }), 'abc.def.ghi');
  assert.equal(extractBearerToken({ Authorization: 'bearer my-jwt-token' }), 'my-jwt-token');
  assert.equal(extractBearerToken({ authorization: 'Basic xyz' }), null);
  assert.equal(extractBearerToken({}), null);

  assert.equal(validateDeleteStaffPayload({}).valid, false);
  const delOk = validateDeleteStaffPayload({ userId: '550e8400-e29b-41d4-a716-446655440000' });
  assert.equal(delOk.valid, true);
});

test('all five Vercel staff handlers handle OPTIONS preflight and enforce allowed HTTP methods', async () => {
  const handlers = [
    { name: 'create', fn: createStaffHandler, disallowed: 'GET' },
    { name: 'update', fn: updateStaffHandler, disallowed: 'GET' },
    { name: 'deactivate', fn: deactivateStaffHandler, disallowed: 'DELETE' },
    { name: 'reset-password', fn: resetPasswordHandler, disallowed: 'PUT' },
    { name: 'delete', fn: deleteStaffHandler, disallowed: 'GET' },
  ];

  for (const h of handlers) {
    const optRes = createMockResponse();
    await h.fn({ method: 'OPTIONS', headers: {} } as never, optRes as never);
    assert.equal(optRes.getStatus(), 204, `${h.name} OPTIONS should return 204`);

    const badRes = createMockResponse();
    await h.fn({ method: h.disallowed, headers: {} } as never, badRes as never);
    assert.equal(badRes.getStatus(), 405, `${h.name} ${h.disallowed} should return 405`);
    assert.equal((badRes.getBody() as { ok: boolean }).ok, false);
    assert.equal(badRes.getHeaders()['access-control-allow-origin'], undefined);
  }
});

test('staff handlers fail closed with 503 when service role key is missing and 401 when Bearer token is missing', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevViteUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevAltKey = process.env.SUPABASE_SERVICE_KEY;

  try {
    // 1. Missing service role key -> 503
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SERVICE_KEY;

    const noKeyRes = createMockResponse();
    await createStaffHandler(
      { method: 'POST', headers: { authorization: 'Bearer fake-token' }, body: {} } as never,
      noKeyRes as never
    );
    assert.equal(noKeyRes.getStatus(), 503);
    assert.equal((noKeyRes.getBody() as { ok: boolean }).ok, false);

    // 2. Configured env, missing Bearer token -> 401 across all 5 routes
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy-service-role-key-for-unit-test';

    for (const fn of [
      createStaffHandler,
      updateStaffHandler,
      deactivateStaffHandler,
      resetPasswordHandler,
      deleteStaffHandler,
    ]) {
      const noAuthRes = createMockResponse();
      await fn({ method: 'POST', headers: {}, body: {} } as never, noAuthRes as never);
      assert.equal(noAuthRes.getStatus(), 401);
      const body = noAuthRes.getBody() as { ok: boolean; code?: string };
      assert.equal(body.ok, false);
      assert.equal(body.code, 'missing_token');
    }
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;

    if (prevViteUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = prevViteUrl;

    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;

    if (prevAltKey === undefined) delete process.env.SUPABASE_SERVICE_KEY;
    else process.env.SUPABASE_SERVICE_KEY = prevAltKey;
  }
});

test('createStaffHandler rejects anon or publishable keys in SUPABASE_SERVICE_ROLE_KEY with HTTP 503 (never 401)', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const anonPayload = Buffer.from(JSON.stringify({ role: 'anon', iss: 'supabase' })).toString('base64url');
  const anonJwt = `${header}.${anonPayload}.sig`;

  try {
    process.env.SUPABASE_URL = 'https://example.supabase.co';

    for (const badKey of [anonJwt, 'sb_publishable_fake_key_123']) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = badKey;
      const res = createMockResponse();
      await createStaffHandler(
        { method: 'POST', headers: { authorization: 'Bearer valid.looking.jwt' }, body: {} } as never,
        res as never
      );
      assert.equal(res.getStatus(), 503);
      const body = res.getBody() as { ok: boolean; error: string };
      assert.equal(body.ok, false);
      assert.match(body.error, /anon|publishable/i);
    }
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('getServerSupabaseConfig normalizes SUPABASE_URL when Data API /rest/v1 subpath is accidentally included', async () => {
  const { getServerSupabaseConfig } = await import('../../api/_lib/supabaseAdmin.ts');
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = 'https://inbpqtepkhifirknvptj.supabase.co/rest/v1/';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key_123456';
    const cfg = getServerSupabaseConfig();
    assert.equal(cfg.ok, true);
    if (cfg.ok) {
      assert.equal(cfg.supabaseUrl, 'https://inbpqtepkhifirknvptj.supabase.co');
    }
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('inspectKeyType accurately classifies keys and detects quotes/whitespace', async () => {
  const { inspectKeyType } = await import('../../api/_lib/supabaseAdmin.ts');

  assert.equal(inspectKeyType('').format, 'none');
  assert.equal(inspectKeyType(undefined).format, 'none');

  const sbSec = inspectKeyType('sb_secret_abcdef123456');
  assert.equal(sbSec.format, 'sb_secret');
  assert.equal(sbSec.hadQuotesOrWhitespace, false);

  const sbSecQuoted = inspectKeyType('"sb_secret_abcdef123456"');
  assert.equal(sbSecQuoted.format, 'sb_secret');
  assert.equal(sbSecQuoted.hadQuotesOrWhitespace, true);

  const sbPub = inspectKeyType('sb_publishable_xyz789');
  assert.equal(sbPub.format, 'sb_publishable');

  // Test synthetic JWTs with role: "anon" vs role: "service_role"
  const makeJwt = (role: string) => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url');
    return `${header}.${payload}.signature`;
  };

  const anonJwt = inspectKeyType(makeJwt('anon'));
  assert.equal(anonJwt.format, 'jwt_anon');

  const servJwt = inspectKeyType(makeJwt('service_role'));
  assert.equal(servJwt.format, 'jwt_service_role');
});

test('debug handler /api/staff/debug returns safe diagnostic output without leaking secrets', async () => {
  const debugHandler = (await import('../../api/staff/debug.ts')).default;

  // 1. OPTIONS preflight
  const optRes = createMockResponse();
  await debugHandler({ method: 'OPTIONS', headers: {} } as never, optRes as never);
  assert.equal(optRes.getStatus(), 204);

  // 2. Disallowed method
  const delRes = createMockResponse();
  await debugHandler({ method: 'DELETE', headers: {} } as never, delRes as never);
  assert.equal(delRes.getStatus(), 405);

  // 3. GET execution
  const getRes = createMockResponse();
  await debugHandler({ method: 'GET', headers: {} } as never, getRes as never);
  const body = getRes.getBody() as any;

  assert.equal(typeof body, 'object');
  assert.equal(body.service, 'milecarepos');
  assert.equal(typeof body.config, 'object');
  assert.equal(typeof body.verdict, 'object');
  assert.ok(Array.isArray(body.verdict.actionableSteps));

  // Verify NO secret is exposed
  const serialized = JSON.stringify(body);
  assert.equal(serialized.includes('dummy-service-role-key'), false);
  assert.equal(serialized.includes('sb_secret_'), false);
});

function makeTestJwt(
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'ES256', typ: 'JWT', kid: 'kid-1' }
): string {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.fakesig`;
}

test('inspectJwtTokenMeta accurately detects well-formed ES256 JWTs, issuer mismatches, and expired tokens', async () => {
  const { inspectJwtTokenMeta, sanitizeAuthVerificationDetail } = await import('./staffAuthBackend.ts');
  const nowMs = 1_750_000_000_000;
  const futureExp = Math.floor((nowMs + 600_000) / 1000);
  const pastExp = Math.floor((nowMs - 60_000) / 1000);

  const malformed = inspectJwtTokenMeta('not.a.valid.jwt', 'https://inbpqtepkhifirknvptj.supabase.co', nowMs);
  assert.equal(malformed.wellFormed, false);

  const matching = inspectJwtTokenMeta(
    makeTestJwt({
      sub: '550e8400-e29b-41d4-a716-446655440000',
      iss: 'https://inbpqtepkhifirknvptj.supabase.co/auth/v1',
      role: 'authenticated',
      exp: futureExp,
    }),
    'https://inbpqtepkhifirknvptj.supabase.co',
    nowMs
  );
  assert.equal(matching.wellFormed, true);
  assert.equal(matching.alg, 'ES256');
  assert.equal(matching.issuerMismatch, false);
  assert.equal(matching.isExpired, false);

  const mismatch = inspectJwtTokenMeta(
    makeTestJwt({
      sub: '550e8400-e29b-41d4-a716-446655440000',
      iss: 'https://otherproject.supabase.co/auth/v1',
      exp: futureExp,
    }),
    'https://inbpqtepkhifirknvptj.supabase.co',
    nowMs
  );
  assert.equal(mismatch.issuerMismatch, true);
  assert.equal(mismatch.issHost, 'otherproject.supabase.co');
  assert.equal(mismatch.expectedHost, 'inbpqtepkhifirknvptj.supabase.co');

  const expired = inspectJwtTokenMeta(
    makeTestJwt({ iss: 'https://inbpqtepkhifirknvptj.supabase.co/auth/v1', exp: pastExp }),
    'https://inbpqtepkhifirknvptj.supabase.co',
    nowMs
  );
  assert.equal(expired.isExpired, true);

  const scrubbed = sanitizeAuthVerificationDetail('Rejected Bearer abc.def.ghi with key sb_secret_topsecret123');
  assert.equal(scrubbed.includes('sb_secret_topsecret123'), false);
  assert.equal(scrubbed.includes('abc.def.ghi'), false);
});

test('classifySupabaseGetUserError distinguishes revoked sessions, expired tokens, and bad server keys', async () => {
  const { classifySupabaseGetUserError } = await import('./staffAuthBackend.ts');

  const revoked = classifySupabaseGetUserError({
    status: 403,
    code: 'session_not_found',
    message: 'Session from session_id claim in JWT does not exist',
  });
  assert.equal(revoked.code, 'session_not_found');
  assert.equal(revoked.status, 401);
  assert.equal(revoked.kind, 'session_not_found');

  const expired = classifySupabaseGetUserError({ status: 401, message: 'token is expired' });
  assert.equal(expired.code, 'token_expired');

  const badKey = classifySupabaseGetUserError({ status: 401, message: 'Invalid API key' });
  assert.equal(badKey.code, 'invalid_server_key');
  assert.equal(badKey.status, 503);

  const other = classifySupabaseGetUserError({ status: 403, message: 'Invalid signature format' });
  assert.equal(other.kind, 'allow_jwks_fallback');
});

test('verifyAccessTokenWithSupabaseAdmin rejects session_not_found and uses ES256 getClaims+getUserById fallback securely', async () => {
  const { verifyAccessTokenWithSupabaseAdmin } = await import('../../api/_lib/supabaseAdmin.ts');
  const futureExp = Math.floor((Date.now() + 600_000) / 1000);
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const es256Jwt = makeTestJwt({
    sub: userId,
    iss: 'https://inbpqtepkhifirknvptj.supabase.co/auth/v1',
    role: 'authenticated',
    exp: futureExp,
  });

  // 1. Mismatched issuer fails immediately
  const wrongIssuerJwt = makeTestJwt({
    sub: userId,
    iss: 'https://differentproject.supabase.co/auth/v1',
    role: 'authenticated',
    exp: futureExp,
  });
  const mismatchRes = await verifyAccessTokenWithSupabaseAdmin(
    {} as never,
    wrongIssuerJwt,
    'https://inbpqtepkhifirknvptj.supabase.co'
  );
  assert.equal(mismatchRes.ok, false);
  if (!mismatchRes.ok) {
    assert.equal(mismatchRes.code, 'project_mismatch');
    assert.equal(mismatchRes.status, 401);
  }

  // 2. Revoked session MUST NOT fall back to getClaims
  let getClaimsCalled = false;
  const revokedRes = await verifyAccessTokenWithSupabaseAdmin(
    {
      auth: {
        getUser: async () => ({
          data: { user: null },
          error: { status: 403, code: 'session_not_found', message: 'Auth session missing!' },
        }),
        getClaims: async () => {
          getClaimsCalled = true;
          return { data: null, error: null };
        },
      },
    } as never,
    es256Jwt,
    'https://inbpqtepkhifirknvptj.supabase.co'
  );
  assert.equal(revokedRes.ok, false);
  assert.equal(getClaimsCalled, false);
  if (!revokedRes.ok) {
    assert.equal(revokedRes.code, 'session_not_found');
  }

  // 3. Valid ES256 JWKS + Admin user lookup succeeds when getUser returns a non-revocation error
  const fallbackRes = await verifyAccessTokenWithSupabaseAdmin(
    {
      auth: {
        getUser: async () => ({
          data: { user: null },
          error: { status: 401, message: 'Unexpected GoTrue check response' },
        }),
        getClaims: async () => ({
          data: {
            claims: {
              sub: userId,
              role: 'authenticated',
              iss: 'https://inbpqtepkhifirknvptj.supabase.co/auth/v1',
            },
          },
          error: null,
        }),
        admin: {
          getUserById: async (id: string) => ({
            data: { user: { id, email: 'admin@example.com', app_metadata: { role: 'super_admin' } } },
            error: null,
          }),
        },
      },
    } as never,
    es256Jwt,
    'https://inbpqtepkhifirknvptj.supabase.co'
  );
  assert.equal(fallbackRes.ok, true);
  if (fallbackRes.ok) {
    assert.equal(fallbackRes.method, 'getClaims+getUserById');
    assert.equal(fallbackRes.user.id, userId);
  }
});

