import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  CanonicalRole,
  formatDisplayRole,
  verifyCallerSuperAdminFromRecords,
} from '../../src/utils/staffAuthBackend.ts';

export function getServerSupabaseConfig():
  | { ok: true; supabaseUrl: string; serviceRoleKey: string }
  | { ok: false; error: string } {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();
  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ''
  ).trim();

  if (!supabaseUrl) {
    return {
      ok: false,
      error:
        'Server missing SUPABASE_URL environment variable. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.',
    };
  }

  if (!serviceRoleKey) {
    return {
      ok: false,
      error:
        'Server missing SUPABASE_SERVICE_ROLE_KEY environment variable. Staff accounts cannot be created in Supabase Auth without the server-side service role key.',
    };
  }

  return { ok: true, supabaseUrl, serviceRoleKey };
}

export function createSupabaseAdminClient():
  | { ok: true; client: SupabaseClient }
  | { ok: false; status: number; error: string } {
  const cfg = getServerSupabaseConfig();
  if (!cfg.ok) {
    return { ok: false, status: 503, error: cfg.error };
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

export async function authenticateSuperAdminCaller(
  supabaseAdmin: SupabaseClient,
  jwt: string | null
): Promise<
  | { ok: true; businessId: string; callerUserId: string; callerEmail: string }
  | { ok: false; status: number; error: string }
> {
  if (!jwt) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Missing Authorization Bearer session token.',
    };
  }

  const {
    data: { user: callerUser },
    error: userError,
  } = await supabaseAdmin.auth.getUser(jwt);

  if (userError || !callerUser) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Invalid or expired Supabase access token.',
    };
  }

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

  return {
    ok: true,
    businessId: authCheck.businessId,
    callerUserId: callerUser.id,
    callerEmail: (callerUser.email || '').toLowerCase(),
  };
}

export async function resolveOrCreateRoleId(
  supabaseAdmin: SupabaseClient,
  canonicalRole: CanonicalRole,
  businessId: string
): Promise<string> {
  const findExisting = async (): Promise<string | null> => {
    const { data: existingRoles } = await supabaseAdmin
      .from('roles')
      .select('id, role_name, business_id')
      .ilike('role_name', canonicalRole);

    if (existingRoles && existingRoles.length > 0) {
      const businessSpecific = existingRoles.find(
        (r) => r.business_id && String(r.business_id) === String(businessId)
      );
      if (businessSpecific?.id) return String(businessSpecific.id);

      const globalRole = existingRoles.find((r) => !r.business_id);
      if (globalRole?.id) return String(globalRole.id);
      return String(existingRoles[0].id);
    }
    return null;
  };

  // 1. Look up role for this business or global seeded role
  const existingId = await findExisting();
  if (existingId) return existingId;

  // 2. Insert canonical global role if not seeded yet
  const { data: inserted, error: insertErr } = await supabaseAdmin
    .from('roles')
    .insert({
      role_name: canonicalRole,
      description: formatDisplayRole(canonicalRole),
      business_id: null,
    })
    .select('id')
    .single();

  if (!insertErr && inserted?.id) {
    return String(inserted.id);
  }

  // 3. Handle concurrent insert race condition by re-querying
  const retriedId = await findExisting();
  if (retriedId) return retriedId;

  // Fallback for legacy TEXT schema if roles table does not exist
  if (insertErr && (insertErr.code === '42P01' || insertErr.code === 'PGRST205')) {
    return canonicalRole;
  }

  throw new Error(
    `Unable to resolve role_id for '${canonicalRole}': ${insertErr?.message || 'Unknown error'}`
  );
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
        granted_by: grantedByUserId,
      }))
    );

    if (insertPermsErr) {
      throw new Error(`Failed to assign user permissions: ${insertPermsErr.message}`);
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
