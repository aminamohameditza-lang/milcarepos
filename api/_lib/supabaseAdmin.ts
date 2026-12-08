import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  type CanonicalRole,
  classifySupabaseGetUserError,
  formatDisplayRole,
  inspectJwtTokenMeta,
  sanitizeAuthVerificationDetail,
  verifyCallerSuperAdminFromRecords,
} from '../../src/utils/staffAuthBackend.ts';

export interface ServerSupabaseConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  urlSource: string;
  keySource: string;
  keyType: 'sb_secret' | 'jwt_service_role' | 'jwt_anon' | 'sb_publishable' | 'unknown' | 'none';
  hadQuotesOrWhitespace: boolean;
}

export function inspectKeyType(key: string | undefined | null): {
  format: 'sb_secret' | 'jwt_service_role' | 'jwt_anon' | 'sb_publishable' | 'unknown' | 'none';
  length: number;
  prefix: string;
  hadQuotesOrWhitespace: boolean;
} {
  if (!key) {
    return { format: 'none', length: 0, prefix: '', hadQuotesOrWhitespace: false };
  }

  const raw = String(key);
  const trimmed = raw.trim();
  const hadQuotesOrWhitespace = raw !== trimmed || /^["'].*["']$/.test(raw);
  const clean = trimmed.replace(/^["']|["']$/g, '').trim();

  let prefix = clean.slice(0, 7);
  if (clean.length > 7) prefix += '...';

  if (!clean) {
    return { format: 'none', length: 0, prefix: '', hadQuotesOrWhitespace };
  }

  if (clean.startsWith('sb_secret_')) {
    return { format: 'sb_secret', length: clean.length, prefix, hadQuotesOrWhitespace };
  }

  if (clean.startsWith('sb_publishable_')) {
    return { format: 'sb_publishable', length: clean.length, prefix, hadQuotesOrWhitespace };
  }

  if (clean.startsWith('eyJ')) {
    try {
      const parts = clean.split('.');
      if (parts.length >= 2) {
        const payloadStr = Buffer.from(parts[1], 'base64').toString('utf8');
        const payload = JSON.parse(payloadStr);
        if (payload.role === 'anon') {
          return { format: 'jwt_anon', length: clean.length, prefix, hadQuotesOrWhitespace };
        }
        if (payload.role === 'service_role') {
          return { format: 'jwt_service_role', length: clean.length, prefix, hadQuotesOrWhitespace };
        }
      }
    } catch {
      // Ignore JWT parse error
    }
  }

  return { format: 'unknown', length: clean.length, prefix, hadQuotesOrWhitespace };
}

export function getServerSupabaseConfig():
  | ({ ok: true } & ServerSupabaseConfig)
  | { ok: false; error: string } {
  let urlSource = '';
  let rawUrl = '';
  if (process.env.SUPABASE_URL) {
    rawUrl = process.env.SUPABASE_URL;
    urlSource = 'SUPABASE_URL';
  } else if (process.env.VITE_SUPABASE_URL) {
    rawUrl = process.env.VITE_SUPABASE_URL;
    urlSource = 'VITE_SUPABASE_URL';
  } else if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    urlSource = 'NEXT_PUBLIC_SUPABASE_URL';
  }

  let keySource = '';
  let rawKey = '';
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    keySource = 'SUPABASE_SERVICE_ROLE_KEY';
  } else if (process.env.SUPABASE_SECRET_KEY) {
    rawKey = process.env.SUPABASE_SECRET_KEY;
    keySource = 'SUPABASE_SECRET_KEY';
  } else if (process.env.SUPABASE_SERVICE_KEY) {
    rawKey = process.env.SUPABASE_SERVICE_KEY;
    keySource = 'SUPABASE_SERVICE_KEY';
  } else if (process.env.SERVICE_ROLE_KEY) {
    rawKey = process.env.SERVICE_ROLE_KEY;
    keySource = 'SERVICE_ROLE_KEY';
  }

  let cleanUrl = rawUrl.replace(/^["'\s]+|["'\s]+$/g, '').trim().replace(/\/+$/, '');
  if (cleanUrl) {
    try {
      const parsed = new URL(cleanUrl);
      const lowerPath = parsed.pathname.toLowerCase();
      if (
        parsed.hostname.endsWith('.supabase.co') ||
        parsed.hostname.endsWith('.supabase.in') ||
        lowerPath.startsWith('/rest/v1') ||
        lowerPath.startsWith('/auth/v1') ||
        lowerPath.startsWith('/storage/v1') ||
        lowerPath.startsWith('/functions/v1') ||
        lowerPath.startsWith('/graphql/v1')
      ) {
        cleanUrl = parsed.origin;
      }
    } catch {
      // Keep cleanUrl as-is so downstream validator reports malformed URL clearly
    }
  }
  const cleanKey = rawKey.replace(/^["'\s]+|["'\s]+$/g, '').trim();

  if (!cleanUrl) {
    return {
      ok: false,
      error:
        'Server missing SUPABASE_URL environment variable. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.',
    };
  }

  if (!cleanKey) {
    return {
      ok: false,
      error:
        'Server missing SUPABASE_SERVICE_ROLE_KEY environment variable. Staff accounts cannot be created in Supabase Auth without the server-side service role key.',
    };
  }

  const meta = inspectKeyType(rawKey);

  return {
    ok: true,
    supabaseUrl: cleanUrl,
    serviceRoleKey: cleanKey,
    urlSource,
    keySource,
    keyType: meta.format,
    hadQuotesOrWhitespace: meta.hadQuotesOrWhitespace,
  };
}

export function createSupabaseAdminClient():
  | { ok: true; client: SupabaseClient }
  | { ok: false; status: number; error: string } {
  const cfg = getServerSupabaseConfig();
  if (!cfg.ok) {
    return { ok: false, status: 503, error: cfg.error };
  }

  if (cfg.keyType === 'jwt_anon' || cfg.keyType === 'sb_publishable') {
    return {
      ok: false,
      status: 503,
      error:
        'Server misconfiguration: SUPABASE_SERVICE_ROLE_KEY is set to a public anon/publishable key instead of the server-side service role secret key.',
    };
  }

  const client = createClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return { ok: true, client };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | undefined | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function extractBearerToken(
  headers: Record<string, string | string[] | undefined>
): string | null {
  const raw = headers.authorization || headers.Authorization;
  const headerVal = Array.isArray(raw) ? raw[0] : raw;
  if (!headerVal || typeof headerVal !== 'string') return null;
  if (!headerVal.toLowerCase().startsWith('bearer ')) return null;
  const token = headerVal.slice(7).trim();
  return token || null;
}

export async function verifyAccessTokenWithSupabaseAdmin(
  supabaseAdmin: SupabaseClient,
  jwt: string | null,
  expectedSupabaseUrl?: string | null
): Promise<
  | { ok: true; user: User; method: 'getUser' | 'getClaims+getUserById' }
  | { ok: false; status: number; code: string; error: string }
> {
  if (!jwt) {
    return {
      ok: false,
      status: 401,
      code: 'missing_token',
      error: 'Unauthorized: Missing Authorization Bearer session token.',
    };
  }

  const resolvedCfgUrl =
    expectedSupabaseUrl ??
    (() => {
      const cfg = getServerSupabaseConfig();
      return cfg.ok ? cfg.supabaseUrl : null;
    })();

  const meta = inspectJwtTokenMeta(jwt, resolvedCfgUrl);
  if (!meta.wellFormed) {
    return {
      ok: false,
      status: 401,
      code: 'invalid_token',
      error:
        'Unauthorized: Malformed Supabase access token. Please sign out and sign in again.',
    };
  }

  if (meta.issuerMismatch) {
    return {
      ok: false,
      status: 401,
      code: 'project_mismatch',
      error: `Unauthorized: Access token was issued by '${meta.issHost}' instead of server project '${meta.expectedHost}'. Please sign out and sign in again.`,
    };
  }

  if (meta.isExpired) {
    return {
      ok: false,
      status: 401,
      code: 'token_expired',
      error: 'Unauthorized: Expired Supabase access token.',
    };
  }

  const isBannedUser = (u: User | null | undefined): boolean => {
    const bannedUntil = (u as { banned_until?: string | null } | null | undefined)?.banned_until;
    if (!bannedUntil) return false;
    const ms = Date.parse(bannedUntil);
    return Number.isFinite(ms) && ms > Date.now();
  };

  const {
    data: { user: directUser },
    error: userError,
  } = await supabaseAdmin.auth.getUser(jwt);

  if (!userError && directUser) {
    if (isBannedUser(directUser)) {
      return {
        ok: false,
        status: 403,
        code: 'account_suspended',
        error: 'Forbidden: Your administrator account is suspended in Supabase Auth.',
      };
    }
    return { ok: true, user: directUser, method: 'getUser' };
  }

  const classified = classifySupabaseGetUserError(userError);
  console.warn('[verifyAccessTokenWithSupabaseAdmin] getUser failed:', {
    status: (userError as { status?: number } | null)?.status,
    code: (userError as { code?: string } | null)?.code,
    kind: classified.kind,
    alg: meta.alg,
    issHost: meta.issHost,
    message: sanitizeAuthVerificationDetail(userError?.message),
  });

  if (classified.kind !== 'allow_jwks_fallback') {
    return {
      ok: false,
      status: classified.status,
      code: classified.code,
      error: classified.error,
    };
  }

  // Fallback for ES256/RS256 asymmetric JWTs: verify signature cryptographically via JWKS + verify user via Admin API
  if (meta.alg && !meta.alg.toUpperCase().startsWith('HS') && typeof supabaseAdmin.auth.getClaims === 'function') {
    try {
      const { data: claimsData, error: claimsErr } = await supabaseAdmin.auth.getClaims(jwt);
      const claims = claimsData?.claims as Record<string, unknown> | undefined;
      const sub = typeof claims?.sub === 'string' ? claims.sub : '';
      const roleClaim = typeof claims?.role === 'string' ? claims.role : '';

      if (!claimsErr && claims && isValidUuid(sub) && roleClaim === 'authenticated') {
        const { data: adminUserData, error: adminUserErr } = await supabaseAdmin.auth.admin.getUserById(sub);
        const adminUser = adminUserData?.user;

        if (!adminUserErr && adminUser) {
          if (isBannedUser(adminUser)) {
            return {
              ok: false,
              status: 403,
              code: 'account_suspended',
              error: 'Forbidden: Your administrator account is suspended in Supabase Auth.',
            };
          }
          return { ok: true, user: adminUser, method: 'getClaims+getUserById' };
        }
      } else if (claimsErr) {
        const safeClaimsMsg = sanitizeAuthVerificationDetail(claimsErr.message);
        const lowerClaimsMsg = safeClaimsMsg.toLowerCase();
        if (lowerClaimsMsg.includes('expired')) {
          return {
            ok: false,
            status: 401,
            code: 'token_expired',
            error: 'Unauthorized: Expired Supabase access token.',
          };
        }
        return {
          ok: false,
          status: 401,
          code: 'invalid_token',
          error: safeClaimsMsg
            ? `Unauthorized: Token signature check failed (${safeClaimsMsg}).`
            : classified.error,
        };
      }
    } catch (claimsEx) {
      console.warn(
        '[verifyAccessTokenWithSupabaseAdmin] getClaims verification threw:',
        claimsEx instanceof Error ? claimsEx.message : claimsEx
      );
    }
  }

  return {
    ok: false,
    status: classified.status,
    code: classified.code,
    error: classified.error,
  };
}

export async function authenticateSuperAdminCaller(
  supabaseAdmin: SupabaseClient,
  jwt: string | null
): Promise<
  | { ok: true; businessId: string; callerUserId: string; callerEmail: string }
  | { ok: false; status: number; error: string; code?: string }
> {
  const tokenRes = await verifyAccessTokenWithSupabaseAdmin(supabaseAdmin, jwt);
  if (!tokenRes.ok) {
    return tokenRes;
  }
  const callerUser = tokenRes.user;

  const { data: callerProfile } = await supabaseAdmin
    .from('profiles')
    .select('id, business_id, role_id, account_status')
    .eq('id', callerUser.id)
    .maybeSingle();

  let callerRoleName: string | null = null;
  if (callerProfile?.role_id) {
    const { data: roleRow } = await supabaseAdmin
      .from('roles')
      .select('role_name')
      .eq('id', callerProfile.role_id)
      .maybeSingle();
    callerRoleName = (roleRow?.role_name as string | undefined) || null;
  }

  const { data: callerBusiness } = await supabaseAdmin
    .from('businesses')
    .select('id')
    .eq('owner_id', callerUser.id)
    .limit(1)
    .maybeSingle();

  const { data: callerTenant } = await supabaseAdmin
    .from('tenants')
    .select('id')
    .eq('owner_user_id', callerUser.id)
    .limit(1)
    .maybeSingle();

  // Never read user_metadata for authorization — only database records & service-managed app_metadata
  const authCheck = verifyCallerSuperAdminFromRecords({
    callerUserId: callerUser.id,
    callerEmail: callerUser.email,
    profile: callerProfile
      ? {
          id: callerProfile.id,
          business_id: callerProfile.business_id ? String(callerProfile.business_id) : null,
          role_id: callerProfile.role_id ? String(callerProfile.role_id) : null,
          role_name: callerRoleName,
          account_status: callerProfile.account_status,
        }
      : null,
    ownedBusinessId: callerBusiness?.id ? String(callerBusiness.id) : null,
    ownedTenantId: callerTenant?.id ? String(callerTenant.id) : null,
    jwtRole: (callerUser.app_metadata?.role as string | undefined) || null,
    jwtBusinessId: (callerUser.app_metadata?.business_id as string | undefined) || null,
  });

  if (!authCheck.authorized) {
    return {
      ok: false,
      status: authCheck.status,
      error: authCheck.error,
    };
  }

  let verifiedBusinessId = authCheck.businessId;

  // Guarantee verifiedBusinessId is a valid UUID present in public.businesses table
  if (isValidUuid(verifiedBusinessId)) {
    const { data: bRow } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('id', verifiedBusinessId)
      .maybeSingle();

    if (!bRow) {
      await supabaseAdmin.from('businesses').upsert(
        {
          id: verifiedBusinessId,
          business_name: 'My Business',
          owner_id: callerUser.id,
        },
        { onConflict: 'id' }
      );
    }
  } else {
    // verifiedBusinessId is not a UUID (e.g. 't-1' or text slug)
    const { data: ownedB } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('owner_id', callerUser.id)
      .limit(1)
      .maybeSingle();

    if (ownedB?.id && isValidUuid(String(ownedB.id))) {
      verifiedBusinessId = String(ownedB.id);
    } else {
      const newUuid = crypto.randomUUID();
      await supabaseAdmin.from('businesses').insert({
        id: newUuid,
        business_name: 'My Business',
        owner_id: callerUser.id,
      });
      verifiedBusinessId = newUuid;
    }

    if (callerProfile) {
      await supabaseAdmin
        .from('profiles')
        .update({ business_id: verifiedBusinessId })
        .eq('id', callerUser.id);
    }
  }

  return {
    ok: true,
    businessId: verifiedBusinessId,
    callerUserId: callerUser.id,
    callerEmail: (callerUser.email || '').toLowerCase(),
  };
}

export async function resolveOrCreateRoleId(
  supabaseAdmin: SupabaseClient,
  canonicalRole: CanonicalRole,
  businessId: string
): Promise<string | null> {
  const findExisting = async (): Promise<string | null> => {
    try {
      const { data: existingRoles } = await supabaseAdmin
        .from('roles')
        .select('id, role_name, business_id')
        .ilike('role_name', canonicalRole);

      if (existingRoles && existingRoles.length > 0) {
        const businessSpecific = existingRoles.find(
          (r) => r.business_id && String(r.business_id) === String(businessId)
        );
        if (businessSpecific?.id && isValidUuid(String(businessSpecific.id))) {
          return String(businessSpecific.id);
        }

        const globalRole = existingRoles.find((r) => !r.business_id);
        if (globalRole?.id && isValidUuid(String(globalRole.id))) {
          return String(globalRole.id);
        }

        const firstValid = existingRoles.find((r) => isValidUuid(String(r.id)));
        if (firstValid?.id) {
          return String(firstValid.id);
        }
      }
    } catch {
      // non-fatal
    }
    return null;
  };

  try {
    // 1. Look up role for this business or global seeded role
    const existingId = await findExisting();
    if (existingId) return existingId;

    // 2. Insert canonical global role if not seeded yet
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('roles')
      .insert({
        role_name: canonicalRole,
        description: formatDisplayRole(canonicalRole),
        business_id: isValidUuid(businessId) ? businessId : null,
      })
      .select('id')
      .single();

    if (!insertErr && inserted?.id && isValidUuid(String(inserted.id))) {
      return String(inserted.id);
    }

    // 3. Handle concurrent insert race condition by re-querying
    const retriedId = await findExisting();
    if (retriedId) return retriedId;

    return null;
  } catch (err) {
    console.warn('[resolveOrCreateRoleId] Non-fatal fallback for role_id:', err);
    return null;
  }
}

export async function syncUserPermissions(
  supabaseAdmin: SupabaseClient,
  targetUserId: string,
  grantedByUserId: string,
  permissionNames: string[]
): Promise<void> {
  const { error: deleteErr } = await supabaseAdmin
    .from('user_permissions')
    .delete()
    .eq('user_id', targetUserId);

  if (deleteErr && deleteErr.code !== '42P01' && deleteErr.code !== 'PGRST205') {
    throw new Error(`Failed to clear existing user permissions: ${deleteErr.message}`);
  }

  if (permissionNames.length === 0) return;

  // Ensure each permission_name exists in public.permissions
  const { data: existingPerms, error: fetchPermsErr } = await supabaseAdmin
    .from('permissions')
    .select('id, permission_name');

  if (fetchPermsErr) {
    if (fetchPermsErr.code === '42P01' || fetchPermsErr.code === 'PGRST205') {
      return;
    }
    throw new Error(`Failed to load permissions catalog: ${fetchPermsErr.message}`);
  }

  const permMap = new Map<string, string>();
  for (const row of existingPerms || []) {
    if (row.permission_name && row.id) {
      permMap.set(String(row.permission_name).toLowerCase(), String(row.id));
    }
  }

  const missingNames = permissionNames.filter((name) => !permMap.has(name.toLowerCase()));
  if (missingNames.length > 0) {
    const { data: createdPerms, error: upsertPermsErr } = await supabaseAdmin
      .from('permissions')
      .upsert(
        missingNames.map((name) => ({
          permission_name: name,
          description: `Module permission: ${name}`,
        })),
        { onConflict: 'permission_name' }
      )
      .select('id, permission_name');

    if (upsertPermsErr) {
      throw new Error(`Failed to register permissions: ${upsertPermsErr.message}`);
    }

    for (const row of createdPerms || []) {
      if (row.permission_name && row.id) {
        permMap.set(String(row.permission_name).toLowerCase(), String(row.id));
      }
    }
  }

  const resolvedPermissionIds = permissionNames
    .map((name) => permMap.get(name.toLowerCase()))
    .filter((id): id is string => Boolean(id));

  if (resolvedPermissionIds.length > 0) {
    const { error: insertPermsErr } = await supabaseAdmin.from('user_permissions').insert(
      resolvedPermissionIds.map((permissionId) => ({
        user_id: targetUserId,
        permission_id: permissionId,
        granted_by: isValidUuid(grantedByUserId) ? grantedByUserId : null,
      }))
    );

    if (insertPermsErr && insertPermsErr.code !== '42P01' && insertPermsErr.code !== 'PGRST205') {
      console.warn('[syncUserPermissions] Warning: unable to assign user_permissions:', insertPermsErr.message);
    }
  }
}

export async function syncLegacyStaffTables(
  supabaseAdmin: SupabaseClient,
  params: {
    userId: string;
    businessId: string;
    branchId: string;
    fullName: string;
    email: string;
    phone: string;
    displayRole: string;
    salary: number;
    accountStatus: string;
    permissions: string[];
    customDuties: string[];
    assignedBy: string;
  }
): Promise<void> {
  try {
    await supabaseAdmin.from('employees').upsert({
      id: params.userId,
      tenant_id: params.businessId,
      business_id: params.businessId,
      branch_id: params.branchId,
      name: params.fullName,
      email: params.email,
      phone: params.phone,
      position: params.displayRole,
      salary: params.salary,
      status: params.accountStatus,
      joined_date: new Date().toISOString().split('T')[0],
      duties: params.permissions,
      custom_duties: params.customDuties,
      assigned_by: params.assignedBy,
      duties_updated_at: new Date().toISOString(),
    });
  } catch {
    // Best-effort sync; tenants table may not contain UUID business_id in SQL-only setups
  }

  try {
    await supabaseAdmin.from('tenant_users').upsert({
      id: params.userId,
      tenant_id: params.businessId,
      auth_user_id: params.userId,
      name: params.fullName,
      email: params.email,
      role: params.displayRole,
      branch_id: params.branchId,
    });
  } catch {
    // Best-effort sync
  }
}

export function prepareStaffApiHeaders(res: VercelResponse, allowed: string[]) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Allow', [...allowed, 'OPTIONS'].join(', '));
  res.setHeader('Access-Control-Allow-Methods', [...allowed, 'OPTIONS'].join(', '));
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function sendMethodNotAllowed(req: VercelRequest, res: VercelResponse, allowed: string[]) {
  prepareStaffApiHeaders(res, allowed);
  return res.status(405).json({ ok: false, error: `Method ${req.method} not allowed` });
}
