import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getServerSupabaseConfig,
  createSupabaseAdminClient,
  inspectKeyType,
  extractBearerToken,
  verifyAccessTokenWithSupabaseAdmin,
  prepareStaffApiHeaders,
} from '../_lib/supabaseAdmin.ts';
import { inspectJwtTokenMeta } from '../../src/utils/staffAuthBackend.ts';

export interface DiagnosticResult {
  ok: boolean;
  timestamp: string;
  service: string;
  runtime: string;
  nodeVersion: string;
  config: {
    supabaseUrlConfigured: boolean;
    supabaseUrlHost: string | null;
    supabaseUrlProtocol: string | null;
    supabaseUrlPath?: string | null;
    urlSource: string | null;
    frontendUrlHost?: string | null;
    serviceRoleKeyConfigured: boolean;
    serviceRoleKeySource: string | null;
    serviceRoleKeyLength: number;
    serviceRoleKeyFormat: 'sb_secret' | 'jwt_service_role' | 'jwt_anon' | 'sb_publishable' | 'unknown' | 'none';
    serviceRoleKeyPrefix: string;
    hasWhitespaceOrQuotes: boolean;
    anonKeyConfigured: boolean;
  };
  networkPing: {
    attempted: boolean;
    reachable: boolean;
    latencyMs: number;
    status: number | null;
    error: string | null;
  };
  supabaseAdminAuthPing: {
    attempted: boolean;
    ok: boolean;
    latencyMs: number;
    status: number | null;
    sampleUserCount: number | null;
    error: string | null;
    errorCode: string | null;
    jwksReachable?: boolean;
    jwksKeyCount?: number;
    callerTokenCheck?: {
      tokenProvided: boolean;
      wellFormed?: boolean;
      alg?: string | null;
      issHost?: string | null;
      issuerMismatch?: boolean;
      isExpired?: boolean;
      expiresInSec?: number | null;
      verified?: boolean;
      verificationMethod?: string;
      errorCode?: string | null;
      error?: string | null;
    };
  };
  databaseTablesPing: {
    attempted: boolean;
    ok: boolean;
    latencyMs: number;
    tables: Record<string, { exists: boolean; count?: number; error?: string }>;
    error: string | null;
  };
  verdict: {
    status: 'READY' | 'WARNING' | 'ERROR';
    summary: string;
    actionableSteps: string[];
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  prepareStaffApiHeaders(res, ['GET', 'POST']);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: `Method ${req.method} not allowed` });
  }

  const startTime = Date.now();
  const cfg = getServerSupabaseConfig();

  const rawUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();

  const rawKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SERVICE_ROLE_KEY ||
    ''
  ).trim();

  let urlHost: string | null = null;
  let urlProtocol: string | null = null;
  let urlPath: string | null = null;
  if (cfg.ok && cfg.supabaseUrl) {
    try {
      const parsed = new URL(cfg.supabaseUrl);
      urlHost = parsed.host;
      urlProtocol = parsed.protocol;
      urlPath = parsed.pathname;
    } catch {
      urlHost = null;
    }
  }

  const keyMeta = inspectKeyType(rawKey);

  const anonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const rawFrontendUrl = (process.env.VITE_SUPABASE_URL || '').trim();
  let frontendUrlHost: string | null = null;
  if (rawFrontendUrl) {
    try {
      frontendUrlHost = new URL(rawFrontendUrl.replace(/^["'\s]+|["'\s]+$/g, '')).host;
    } catch {
      frontendUrlHost = 'invalid-url';
    }
  }

  const diagnostic: DiagnosticResult = {
    ok: false,
    timestamp: new Date().toISOString(),
    service: 'milecarepos',
    runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-express',
    nodeVersion: process.version,
    config: {
      supabaseUrlConfigured: cfg.ok ? Boolean(cfg.supabaseUrl) : false,
      supabaseUrlHost: urlHost,
      supabaseUrlProtocol: urlProtocol,
      supabaseUrlPath: urlPath,
      urlSource: cfg.ok ? cfg.urlSource : (rawUrl ? 'unparsed' : null),
      frontendUrlHost,
      serviceRoleKeyConfigured: cfg.ok ? Boolean(cfg.serviceRoleKey) : false,
      serviceRoleKeySource: cfg.ok ? cfg.keySource : (rawKey ? 'unparsed' : null),
      serviceRoleKeyLength: keyMeta.length,
      serviceRoleKeyFormat: keyMeta.format,
      serviceRoleKeyPrefix: keyMeta.prefix,
      hasWhitespaceOrQuotes: keyMeta.hadQuotesOrWhitespace,
      anonKeyConfigured: Boolean(anonKey),
    },
    networkPing: {
      attempted: false,
      reachable: false,
      latencyMs: 0,
      status: null,
      error: null,
    },
    supabaseAdminAuthPing: {
      attempted: false,
      ok: false,
      latencyMs: 0,
      status: null,
      sampleUserCount: null,
      error: null,
      errorCode: null,
    },
    databaseTablesPing: {
      attempted: false,
      ok: false,
      latencyMs: 0,
      tables: {},
      error: null,
    },
    verdict: {
      status: 'ERROR',
      summary: '',
      actionableSteps: [],
    },
  };

  // 1. Network connectivity test
  if (cfg.ok && cfg.supabaseUrl) {
    diagnostic.networkPing.attempted = true;
    const netStart = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const pingRes = await fetch(`${cfg.supabaseUrl}/auth/v1/health`, {
        method: 'GET',
        headers: {
          apikey: cfg.serviceRoleKey,
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      diagnostic.networkPing.latencyMs = Date.now() - netStart;
      diagnostic.networkPing.status = pingRes.status;
      diagnostic.networkPing.reachable = pingRes.status >= 200 && pingRes.status < 500;
      if (!diagnostic.networkPing.reachable) {
        diagnostic.networkPing.error = `Supabase health check returned HTTP ${pingRes.status}`;
      }
    } catch (netErr) {
      diagnostic.networkPing.latencyMs = Date.now() - netStart;
      diagnostic.networkPing.reachable = false;
      diagnostic.networkPing.error =
        netErr instanceof Error ? netErr.message : 'Network ping failed to reach Supabase project URL.';
    }
  }

  // 2. Supabase Admin API Auth ping
  if (cfg.ok) {
    const adminRes = createSupabaseAdminClient();
    if (adminRes.ok) {
      const supabaseAdmin = adminRes.client;
      diagnostic.supabaseAdminAuthPing.attempted = true;
      const authStart = Date.now();

      try {
        const { data, error } = await supabaseAdmin.auth.admin.listUsers({
          page: 1,
          perPage: 1,
        });
        diagnostic.supabaseAdminAuthPing.latencyMs = Date.now() - authStart;

        if (error) {
          diagnostic.supabaseAdminAuthPing.ok = false;
          diagnostic.supabaseAdminAuthPing.status = (error as { status?: number }).status || 400;
          diagnostic.supabaseAdminAuthPing.error = error.message;
          diagnostic.supabaseAdminAuthPing.errorCode = (error as { code?: string }).code || null;
        } else {
          diagnostic.supabaseAdminAuthPing.ok = true;
          diagnostic.supabaseAdminAuthPing.status = 200;
          diagnostic.supabaseAdminAuthPing.sampleUserCount = data?.users ? data.users.length : 0;
        }

        try {
          const jwksRes = await fetch(`${cfg.supabaseUrl}/auth/v1/.well-known/jwks.json`, {
            method: 'GET',
          });
          if (jwksRes.ok) {
            const jwksJson = (await jwksRes.json().catch(() => ({}))) as { keys?: unknown[] };
            diagnostic.supabaseAdminAuthPing.jwksReachable = true;
            diagnostic.supabaseAdminAuthPing.jwksKeyCount = Array.isArray(jwksJson.keys)
              ? jwksJson.keys.length
              : 0;
          } else {
            diagnostic.supabaseAdminAuthPing.jwksReachable = false;
          }
        } catch {
          diagnostic.supabaseAdminAuthPing.jwksReachable = false;
        }

        // Optional caller token verification probe when Authorization header is passed
        const callerJwt = extractBearerToken(req.headers);
        if (callerJwt) {
          const meta = inspectJwtTokenMeta(callerJwt, cfg.supabaseUrl);
          const verifyRes = await verifyAccessTokenWithSupabaseAdmin(
            supabaseAdmin,
            callerJwt,
            cfg.supabaseUrl
          );
          diagnostic.supabaseAdminAuthPing.callerTokenCheck = {
            tokenProvided: true,
            wellFormed: meta.wellFormed,
            alg: meta.alg,
            issHost: meta.issHost,
            issuerMismatch: meta.issuerMismatch,
            isExpired: meta.isExpired,
            expiresInSec: meta.expiresInSec,
            verified: verifyRes.ok,
            verificationMethod: verifyRes.ok ? verifyRes.method : undefined,
            errorCode: verifyRes.ok ? null : verifyRes.code,
            error: verifyRes.ok ? null : verifyRes.error,
          };
        } else {
          diagnostic.supabaseAdminAuthPing.callerTokenCheck = {
            tokenProvided: false,
          };
        }
      } catch (authErr) {
        diagnostic.supabaseAdminAuthPing.latencyMs = Date.now() - authStart;
        diagnostic.supabaseAdminAuthPing.ok = false;
        diagnostic.supabaseAdminAuthPing.status = 500;
        diagnostic.supabaseAdminAuthPing.error =
          authErr instanceof Error ? authErr.message : 'Exception during supabase.auth.admin.listUsers()';
      }

      // 3. Database connectivity test
      diagnostic.databaseTablesPing.attempted = true;
      const dbStart = Date.now();
      const tablesToCheck = ['businesses', 'profiles', 'roles', 'permissions', 'user_permissions', 'tenants', 'employees'];
      let allDbOk = true;

      for (const table of tablesToCheck) {
        try {
          const { count, error } = await supabaseAdmin
            .from(table)
            .select('*', { count: 'exact', head: true });

          if (error) {
            diagnostic.databaseTablesPing.tables[table] = {
              exists: false,
              error: `${error.message} (code: ${error.code})`,
            };
            allDbOk = false;
          } else {
            diagnostic.databaseTablesPing.tables[table] = {
              exists: true,
              count: typeof count === 'number' ? count : 0,
            };
          }
        } catch (tableErr) {
          diagnostic.databaseTablesPing.tables[table] = {
            exists: false,
            error: tableErr instanceof Error ? tableErr.message : 'Table query failed',
          };
          allDbOk = false;
        }
      }

      diagnostic.databaseTablesPing.latencyMs = Date.now() - dbStart;
      diagnostic.databaseTablesPing.ok = allDbOk;
    }
  }

  // 4. Formulate Verdict & Actionable Remediation
  const steps: string[] = [];

  if (!cfg.ok) {
    diagnostic.verdict.status = 'ERROR';
    diagnostic.verdict.summary = cfg.error;

    if (!diagnostic.config.supabaseUrlConfigured) {
      steps.push('Add SUPABASE_URL in Vercel -> Project Settings -> Environment Variables (e.g. https://your-project.supabase.co).');
    }
    if (!diagnostic.config.serviceRoleKeyConfigured) {
      steps.push('Add SUPABASE_SERVICE_ROLE_KEY in Vercel -> Project Settings -> Environment Variables. Copy it from Supabase Dashboard -> Project Settings -> API -> service_role secret.');
    }
  } else if (diagnostic.config.serviceRoleKeyFormat === 'jwt_anon' || diagnostic.config.serviceRoleKeyFormat === 'sb_publishable') {
    diagnostic.verdict.status = 'ERROR';
    diagnostic.verdict.summary =
      'CRITICAL: The key provided in SUPABASE_SERVICE_ROLE_KEY is an ANON / PUBLISHABLE key, not a service role secret key. Admin Auth operations will fail with HTTP 500 or 401.';
    steps.push('Open Supabase Dashboard -> Project Settings -> API.');
    steps.push('Copy the "service_role" secret key (or secret key starting with sb_secret_).');
    steps.push('Paste it into Vercel Environment Variables as SUPABASE_SERVICE_ROLE_KEY (never prefix with VITE_).');
    steps.push('Redeploy your Vercel project.');
  } else if (diagnostic.networkPing.attempted && !diagnostic.networkPing.reachable) {
    diagnostic.verdict.status = 'ERROR';
    diagnostic.verdict.summary = `Supabase host unreachable: ${diagnostic.networkPing.error}`;
    steps.push('Verify your SUPABASE_URL has no typos and is active at https://supabase.com/dashboard.');
    steps.push('Ensure the Supabase project is not paused.');
  } else if (diagnostic.supabaseAdminAuthPing.attempted && !diagnostic.supabaseAdminAuthPing.ok) {
    diagnostic.verdict.status = 'ERROR';
    diagnostic.verdict.summary = `Supabase Auth Admin rejected connection: ${diagnostic.supabaseAdminAuthPing.error}`;
    steps.push('Verify SUPABASE_SERVICE_ROLE_KEY matches the current project service role secret.');
    steps.push('If recently rotated keys, update SUPABASE_SERVICE_ROLE_KEY in Vercel and redeploy.');
  } else if (diagnostic.databaseTablesPing.attempted && !diagnostic.databaseTablesPing.ok) {
    diagnostic.verdict.status = 'WARNING';
    diagnostic.verdict.summary = 'Supabase Auth Admin is connected, but some required database tables are missing.';
    steps.push('Open Supabase Dashboard -> SQL Editor.');
    steps.push('Execute sql migrations from supabase/sql/ in order (001_create_businesses.sql through 009_create_default_staff_roles.sql).');
  } else {
    diagnostic.verdict.status = 'READY';
    diagnostic.verdict.summary = 'Supabase Admin API and database are fully operational. Staff registration is ready.';
    diagnostic.ok = true;
  }

  diagnostic.verdict.actionableSteps = steps;

  return res.status(diagnostic.ok ? 200 : 500).json(diagnostic);
}
