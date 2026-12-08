// Follow Deno and Supabase Edge Functions conventions
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type CanonicalRole =
  | 'super_admin'
  | 'manager'
  | 'cashier'
  | 'accountant'
  | 'storekeeper'
  | 'salesperson';

function isValidUuid(val: string | null | undefined): boolean {
  return Boolean(val && UUID_REGEX.test(val.trim()));
}

function normalizeCanonicalRole(rawRole: string | null | undefined): CanonicalRole {
  const lower = (rawRole || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (
    lower === 'super admin' ||
    lower === 'super administrator' ||
    lower === 'owner' ||
    lower === 'general manager' ||
    lower === 'admin'
  ) {
    return 'super_admin';
  }
  if (lower.includes('manager')) return 'manager';
  if (lower.includes('accountant') || lower.includes('finance')) return 'accountant';
  if (lower.includes('store') || lower.includes('keeper')) return 'storekeeper';
  if (lower.includes('sales')) return 'salesperson';
  return 'cashier';
}

function formatDisplayRole(role: CanonicalRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Administrator';
    case 'manager':
      return 'Branch Manager';
    case 'accountant':
      return 'Accountant';
    case 'storekeeper':
      return 'Store Keeper';
    case 'salesperson':
      return 'Sales Person';
    case 'cashier':
    default:
      return 'Cashier';
  }
}

function getDefaultDutiesForRole(role: CanonicalRole): string[] {
  switch (role) {
    case 'super_admin':
      return ['dashboard', 'pos', 'inventory', 'discounts', 'reports', 'branches', 'expenses', 'crm', 'credit', 'distribution', 'staff', 'audit', 'projects', 'aiDocs', 'sync', 'sms', 'aiAdvisor', 'settings'];
    case 'manager':
      return ['dashboard', 'pos', 'inventory', 'discounts', 'reports', 'branches', 'expenses', 'crm', 'credit', 'distribution', 'sync'];
    case 'accountant':
      return ['dashboard', 'reports', 'expenses', 'credit', 'projects', 'discounts', 'sync'];
    case 'storekeeper':
      return ['dashboard', 'inventory', 'distribution', 'sync'];
    case 'salesperson':
      return ['dashboard', 'pos', 'crm', 'credit', 'sync'];
    case 'cashier':
    default:
      return ['dashboard', 'pos', 'sync'];
  }
}

async function resolveOrCreateRoleId(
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
        const bizMatch = existingRoles.find(
          (r) => r.business_id && String(r.business_id) === String(businessId)
        );
        if (bizMatch?.id && isValidUuid(String(bizMatch.id))) return String(bizMatch.id);

        const globalRole = existingRoles.find((r) => !r.business_id);
        if (globalRole?.id && isValidUuid(String(globalRole.id))) return String(globalRole.id);

        const firstValid = existingRoles.find((r) => isValidUuid(String(r.id)));
        if (firstValid?.id) return String(firstValid.id);
      }
    } catch {
      // non-fatal
    }
    return null;
  };

  try {
    const existing = await findExisting();
    if (existing) return existing;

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

    return await findExisting();
  } catch {
    return null;
  }
}

async function syncUserPermissions(
  supabaseAdmin: SupabaseClient,
  targetUserId: string,
  grantedByUserId: string,
  permissionNames: string[]
): Promise<void> {
  const { error: delErr } = await supabaseAdmin
    .from('user_permissions')
    .delete()
    .eq('user_id', targetUserId);

  if (delErr && delErr.code !== '42P01' && delErr.code !== 'PGRST205') {
    throw new Error(`Failed to clear user permissions: ${delErr.message}`);
  }
  if (permissionNames.length === 0) return;

  const { data: existingPerms, error: permsErr } = await supabaseAdmin
    .from('permissions')
    .select('id, permission_name');

  if (permsErr) {
    if (permsErr.code === '42P01' || permsErr.code === 'PGRST205') return;
    throw new Error(`Failed to read permissions catalog: ${permsErr.message}`);
  }

  const permMap = new Map<string, string>();
  for (const row of existingPerms || []) {
    if (row.permission_name && row.id) {
      permMap.set(String(row.permission_name).toLowerCase(), String(row.id));
    }
  }

  const missing = permissionNames.filter((name) => !permMap.has(name.toLowerCase()));
  if (missing.length > 0) {
    const { data: created } = await supabaseAdmin
      .from('permissions')
      .upsert(
        missing.map((name) => ({
          permission_name: name,
          description: `Module permission: ${name}`,
        })),
        { onConflict: 'permission_name' }
      )
      .select('id, permission_name');
    for (const row of created || []) {
      if (row.permission_name && row.id) {
        permMap.set(String(row.permission_name).toLowerCase(), String(row.id));
      }
    }
  }

  const resolvedIds = permissionNames
    .map((name) => permMap.get(name.toLowerCase()))
    .filter((id): id is string => Boolean(id));

  if (resolvedIds.length > 0) {
    await supabaseAdmin.from('user_permissions').insert(
      resolvedIds.map((permissionId) => ({
        user_id: targetUserId,
        permission_id: permissionId,
        granted_by: isValidUuid(grantedByUserId) ? grantedByUserId : null,
      }))
    );
  }
}

function decodeBase64UrlUtf8(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function inspectJwtMeta(jwt: string, expectedSupabaseUrl: string) {
  let expectedHost: string | null = null;
  try {
    expectedHost = new URL(expectedSupabaseUrl).host.toLowerCase();
  } catch {
    expectedHost = null;
  }
  const parts = jwt.trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { wellFormed: false, alg: null as string | null, issHost: null as string | null, expectedHost, issuerMismatch: false, isExpired: false };
  }
  try {
    const header = JSON.parse(decodeBase64UrlUtf8(parts[0])) as Record<string, unknown>;
    const payload = JSON.parse(decodeBase64UrlUtf8(parts[1])) as Record<string, unknown>;
    let issHost: string | null = null;
    if (typeof payload.iss === 'string') {
      try {
        issHost = new URL(payload.iss).host.toLowerCase();
      } catch {
        issHost = null;
      }
    }
    const expSec = typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null;
    const isExpired = expSec !== null && expSec * 1000 <= Date.now();
    const issuerMismatch = Boolean(issHost && expectedHost && issHost !== expectedHost);
    return {
      wellFormed: true,
      alg: typeof header.alg === 'string' ? header.alg : null,
      issHost,
      expectedHost,
      issuerMismatch,
      isExpired,
    };
  } catch {
    return { wellFormed: false, alg: null as string | null, issHost: null as string | null, expectedHost, issuerMismatch: false, isExpired: false };
  }
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ ok: false, error: 'Method not allowed. Use POST.' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const rawSupabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
    let supabaseUrl = rawSupabaseUrl;
    if (supabaseUrl) {
      try {
        supabaseUrl = new URL(supabaseUrl).origin;
      } catch {
        // retain as-is
      }
    }
    const serviceRoleKey = (
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
      Deno.env.get('SUPABASE_SECRET_KEY') ||
      Deno.env.get('SUPABASE_SERVICE_KEY') ||
      ''
    ).trim();

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge Function secrets.',
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 1. Verify caller's JWT from Authorization header
    const authHeader = req.headers.get('Authorization') || req.headers.get('authorization');
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'missing_token',
          error: 'Unauthorized: Missing or invalid Authorization Bearer header.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const jwt = authHeader.slice(7).trim();
    if (!jwt) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'missing_token',
          error: 'Unauthorized: Empty Authorization Bearer token.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const tokenMeta = inspectJwtMeta(jwt, supabaseUrl);
    if (!tokenMeta.wellFormed) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'invalid_token',
          error: 'Unauthorized: Malformed Supabase access token. Please sign out and sign in again.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (tokenMeta.issuerMismatch) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'project_mismatch',
          error: `Unauthorized: Access token was issued by '${tokenMeta.issHost}' instead of '${tokenMeta.expectedHost}'. Please sign out and sign in again.`,
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (tokenMeta.isExpired) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'token_expired',
          error: 'Unauthorized: Expired Supabase access token.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create Supabase admin client with service_role key (strictly no session persistence)
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user: directUser },
      error: userAuthError,
    } = await supabaseAdmin.auth.getUser(jwt);

    let callerUser = directUser;

    if (userAuthError || !callerUser) {
      const msg = (userAuthError?.message || '').trim();
      const lowerMsg = msg.toLowerCase();
      const rawCode = ((userAuthError as { code?: string } | null)?.code || '').trim().toLowerCase();

      if (
        rawCode === 'session_not_found' ||
        lowerMsg.includes('session_not_found') ||
        lowerMsg.includes('session from session_id claim') ||
        lowerMsg.includes('auth session missing')
      ) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'session_not_found',
            error: 'Your Supabase login session is no longer active on the server. Please sign out and sign in again.',
          }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (lowerMsg.includes('expired')) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'token_expired',
            error: 'Unauthorized: Expired Supabase access token.',
          }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Fallback for asymmetric ES256/RS256 tokens using cryptographic JWKS verification + admin lookup
      if (
        tokenMeta.alg &&
        !tokenMeta.alg.toUpperCase().startsWith('HS') &&
        typeof (supabaseAdmin.auth as unknown as { getClaims?: unknown }).getClaims === 'function'
      ) {
        const claimsRes = await (
          supabaseAdmin.auth as unknown as {
            getClaims: (token: string) => Promise<{ data?: { claims?: Record<string, unknown> }; error?: { message?: string } }>;
          }
        ).getClaims(jwt);
        const claims = claimsRes?.data?.claims;
        const sub = typeof claims?.sub === 'string' ? claims.sub : '';
        const roleClaim = typeof claims?.role === 'string' ? claims.role : '';
        if (!claimsRes?.error && isValidUuid(sub) && roleClaim === 'authenticated') {
          const adminUserRes = await supabaseAdmin.auth.admin.getUserById(sub);
          if (!adminUserRes.error && adminUserRes.data?.user) {
            callerUser = adminUserRes.data.user;
          }
        }
      }

      if (!callerUser) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'invalid_token',
            error: msg ? `Unauthorized: ${msg}` : 'Unauthorized: Invalid or expired Supabase access token.',
          }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2. Verify caller is an active Super Administrator via database records & app_metadata
    const { data: callerProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, business_id, role_id, account_status')
      .eq('id', callerUser.id)
      .maybeSingle();

    const callerStatus = String(callerProfile?.account_status || 'active').toLowerCase();
    if (callerStatus === 'inactive' || callerStatus === 'suspended') {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Forbidden: Your administrator profile is inactive or suspended.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let callerRoleName = '';
    if (callerProfile?.role_id) {
      const { data: roleRow } = await supabaseAdmin
        .from('roles')
        .select('role_name')
        .eq('id', callerProfile.role_id)
        .maybeSingle();
      callerRoleName = String(roleRow?.role_name || callerProfile.role_id || '');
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

    const callerEmail = (callerUser.email || '').toLowerCase().trim();
    const resolvedCallerRole = normalizeCanonicalRole(
      callerRoleName || (callerUser.app_metadata?.role as string | undefined) || ''
    );

    const isSuperAdmin =
      callerEmail === 'admin@milecarepos.com' ||
      resolvedCallerRole === 'super_admin' ||
      Boolean(callerBusiness?.id) ||
      Boolean(callerTenant?.id);

    if (!isSuperAdmin) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Forbidden: Only active Super Administrators can create staff accounts.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let requesterBusinessId = String(
      callerProfile?.business_id ||
        callerBusiness?.id ||
        callerTenant?.id ||
        callerUser.app_metadata?.business_id ||
        ''
    );

    if (!isValidUuid(requesterBusinessId)) {
      const { data: ownedB } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('owner_id', callerUser.id)
        .limit(1)
        .maybeSingle();
      if (ownedB?.id && isValidUuid(String(ownedB.id))) {
        requesterBusinessId = String(ownedB.id);
      } else {
        const newBizId = crypto.randomUUID();
        await supabaseAdmin.from('businesses').insert({
          id: newBizId,
          business_name: 'My Business',
          owner_id: callerUser.id,
        });
        requesterBusinessId = newBizId;
      }
      if (callerProfile) {
        await supabaseAdmin
          .from('profiles')
          .update({ business_id: requesterBusinessId })
          .eq('id', callerUser.id);
      }
    }

    // 3. Validate request payload
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const fullName = String(body.fullName ?? body.full_name ?? body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const phone = String(body.phone ?? '').trim();
    const canonicalRole = normalizeCanonicalRole(String(body.role ?? body.position ?? 'cashier'));
    const displayRole = formatDisplayRole(canonicalRole);
    const branchId = String(body.branchId ?? body.branch_id ?? 'b-1').trim() || 'b-1';
    const rawStatus = String(body.accountStatus ?? body.account_status ?? body.status ?? 'active').toLowerCase();
    const accountStatus =
      rawStatus === 'inactive' || rawStatus === 'disabled'
        ? 'inactive'
        : rawStatus === 'suspended' || rawStatus === 'banned'
        ? 'suspended'
        : 'active';
    const salaryNum = Number(body.salary);
    const salary = Number.isFinite(salaryNum) && salaryNum >= 0 ? salaryNum : 0;
    const assignedBy = String(body.assignedBy ?? body.assigned_by ?? callerEmail ?? 'Super Administrator').trim();

    const rawPerms = Array.isArray(body.permissions)
      ? body.permissions
      : Array.isArray(body.duties)
      ? body.duties
      : getDefaultDutiesForRole(canonicalRole);
    const permissions = Array.from(
      new Set(rawPerms.map((p) => String(p || '').trim()).filter((p) => p.length > 0))
    );
    const finalPermissions = permissions.length > 0 ? permissions : getDefaultDutiesForRole(canonicalRole);

    const rawCustomDuties = Array.isArray(body.customDuties ?? body.custom_duties)
      ? ((body.customDuties ?? body.custom_duties) as unknown[])
      : [];
    const customDuties = Array.from(
      new Set(rawCustomDuties.map((d) => String(d || '').trim()).filter((d) => d.length > 0))
    );

    if (fullName.length < 2) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Staff full name must be at least 2 characters.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (!EMAIL_REGEX.test(email)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'A valid staff email address is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (!password || password.length < 6) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Password must be at least 6 characters long.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Create REAL Auth user using supabaseAdmin.auth.admin.createUser
    const { data: newAuthData, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: canonicalRole,
      },
      app_metadata: {
        role: canonicalRole,
        business_id: requesterBusinessId,
      },
    });

    if (createAuthError || !newAuthData?.user) {
      const msg = createAuthError?.message || 'Failed to create user in Supabase Authentication.';
      const isDuplicate =
        msg.toLowerCase().includes('already') &&
        (msg.toLowerCase().includes('registered') || msg.toLowerCase().includes('exists'));
      const status = isDuplicate
        ? 409
        : createAuthError?.status && createAuthError.status >= 400 && createAuthError.status < 600
        ? createAuthError.status
        : 400;

      return new Response(
        JSON.stringify({
          ok: false,
          error: isDuplicate
            ? `A user with email '${email}' is already registered in Supabase Authentication.`
            : msg,
        }),
        { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const newUserId = newAuthData.user.id;
    let roleId: string | null = null;

    // 5. Resolve role_id UUID, upsert public.profiles, and sync permissions (rollback Auth on failure)
    try {
      roleId = await resolveOrCreateRoleId(supabaseAdmin, canonicalRole, requesterBusinessId);

      const { error: profileError } = await supabaseAdmin.from('profiles').upsert(
        {
          id: newUserId,
          full_name: fullName,
          email,
          phone,
          business_id: requesterBusinessId,
          role_id: isValidUuid(roleId) ? roleId : null,
          account_status: accountStatus,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (profileError) {
        throw new Error(profileError.message);
      }

      if (accountStatus !== 'active') {
        await supabaseAdmin.auth.admin.updateUserById(newUserId, {
          ban_duration: '87600h',
        });
      }

      await syncUserPermissions(supabaseAdmin, newUserId, callerUser.id, finalPermissions);
    } catch (setupErr) {
      console.error('Failed to create staff profile record. Rolling back Auth user:', setupErr);
      await supabaseAdmin.auth.admin.deleteUser(newUserId).catch(() => undefined);
      const detail = setupErr instanceof Error ? setupErr.message : 'Unknown database error';
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Database error while creating staff profile (${detail}). Auth user creation was rolled back.`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 6. Sync to employees and tenant_users operational tables
    try {
      await supabaseAdmin.from('employees').upsert({
        id: newUserId,
        tenant_id: requesterBusinessId,
        business_id: requesterBusinessId,
        branch_id: branchId,
        name: fullName,
        email,
        phone,
        position: displayRole,
        salary,
        status: accountStatus,
        joined_date: new Date().toISOString().split('T')[0],
        duties: finalPermissions,
        custom_duties: customDuties,
        assigned_by: assignedBy,
        duties_updated_at: new Date().toISOString(),
      });
    } catch {
      // non-fatal legacy sync
    }

    try {
      await supabaseAdmin.from('tenant_users').upsert({
        id: newUserId,
        tenant_id: requesterBusinessId,
        auth_user_id: newUserId,
        name: fullName,
        email,
        role: displayRole,
        branch_id: branchId,
      });
    } catch {
      // non-fatal legacy sync
    }

    return new Response(
      JSON.stringify({
        ok: true,
        userId: newUserId,
        businessId: requesterBusinessId,
        roleId: roleId || undefined,
        role: displayRole,
        canonicalRole,
        permissions: finalPermissions,
        accountStatus,
        user: {
          id: newUserId,
          email,
          full_name: fullName,
          role: displayRole,
          canonical_role: canonicalRole,
          role_id: roleId || undefined,
          business_id: requesterBusinessId,
          account_status: accountStatus,
        },
        message: `Staff user ${email} created in Supabase Auth (UUID: ${newUserId}) and linked to business ${requesterBusinessId}.`,
      }),
      { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error in create-staff-user Edge Function:', error);
    return new Response(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : 'Internal server error.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
