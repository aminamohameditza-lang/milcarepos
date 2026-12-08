import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getTenants, getEmployees, saveTenant, setCurrentTenant } from './db';
import { getDefaultDutiesForRole, resolveEmployeeDuties } from '../utils/staffDuties';
import {
  CanonicalRole,
  AccountStatus,
  normalizeCanonicalRole,
  formatDisplayRole,
  resolveAccountTypeForRole,
  resolveLandingTabForRole,
  normalizeAccountStatus,
} from '../utils/staffAuthBackend';
import {
  getSupabaseClient,
  getSupabasePublicEndpointCredentials,
  isSupabaseConfigured,
} from './supabaseClient';
import {
  validateSignInInput,
  validateSignUpInput,
  validateEmailFormat,
  isDuplicateSignUpResponse,
  normalizeSupabaseAuthError,
} from '../utils/authValidation';
import {
  AccessTokenResolution,
  AuthSessionSnapshot,
  fetchWithAutoTokenRefresh,
  resolveValidAccessToken,
} from '../utils/authSession';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  accountType: 'super_admin' | 'business_owner' | 'staff';
  role: string;
  canonicalRole: CanonicalRole;
  businessId: string;
  tenantId: string;
  branchId: string;
  permissions: string[];
  customDuties?: string[];
  defaultRoute: string;
  accountStatus: AccountStatus;
  authProvider: 'supabase';
}

function getAllSuperAdminPermissions(): string[] {
  return [
    'dashboard',
    'pos',
    'inventory',
    'discounts',
    'reports',
    'branches',
    'crm',
    'credit',
    'distribution',
    'staff',
    'audit',
    'projects',
    'aiDocs',
    'sync',
    'sms',
    'aiAdvisor',
    'settings',
  ];
}

function ensureLocalTenantForBusiness(params: {
  businessId: string;
  businessName: string;
  email: string;
}) {
  const existing = getTenants().find((t) => t.id === params.businessId);
  if (existing) {
    if (params.businessName && existing.name !== params.businessName) {
      saveTenant({ ...existing, name: params.businessName });
    } else {
      setCurrentTenant(existing.id);
    }
    return;
  }

  const slugBase =
    (params.businessName || params.email.split('@')[0] || 'business')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'business';

  saveTenant({
    id: params.businessId,
    name: params.businessName || `${params.email.split('@')[0]}'s Business`,
    slug: `${slugBase}-${params.businessId.slice(0, 6)}`,
    businessType: 'retail',
    currency: 'TZS',
    taxRate: 18,
    language: 'en',
    phone: '+255 700 000 000',
    email: params.email,
    address: 'Main Branch',
    subscriptionPlan: 'professional',
    createdAt: new Date().toISOString(),
  });
}

async function resolveRoleIdForClient(
  client: SupabaseClient,
  canonicalRole: CanonicalRole
): Promise<string | null> {
  try {
    const { data } = await client
      .from('roles')
      .select('id, role_name, business_id')
      .ilike('role_name', canonicalRole)
      .order('business_id', { ascending: true, nullsFirst: true })
      .limit(1);

    if (data && data.length > 0 && data[0]?.id) {
      return String(data[0].id);
    }
  } catch {
    // ignore if roles table does not exist yet
  }
  return null;
}

async function provisionSuperAdminWorkspace(
  client: SupabaseClient,
  supaUser: User,
  businessNameInput?: string
): Promise<{
  businessId: string;
  businessName: string;
  roleId: string | null;
}> {
  const cleanEmail = (supaUser.email || '').trim().toLowerCase();
  const metadataName =
    (supaUser.user_metadata?.full_name as string | undefined)?.trim() ||
    (supaUser.user_metadata?.name as string | undefined)?.trim() ||
    cleanEmail.split('@')[0] ||
    'Super Administrator';

  const metadataBiz = (supaUser.user_metadata?.business_name as string | undefined)?.trim();
  const preferredBusinessName =
    (businessNameInput || '').trim() || metadataBiz || `${metadataName}'s Business`;

  let businessId = '';
  let resolvedBusinessName = preferredBusinessName;

  // 1. Check if owner already has a businesses row
  try {
    const { data: existingBiz } = await client
      .from('businesses')
      .select('id, business_name')
      .eq('owner_id', supaUser.id)
      .limit(1)
      .maybeSingle();

    if (existingBiz?.id) {
      businessId = String(existingBiz.id);
      resolvedBusinessName = String(existingBiz.business_name || preferredBusinessName);
    } else {
      const { data: insertedBiz, error: insertBizErr } = await client
        .from('businesses')
        .insert({
          business_name: preferredBusinessName,
          owner_id: supaUser.id,
        })
        .select('id, business_name')
        .single();

      if (!insertBizErr && insertedBiz?.id) {
        businessId = String(insertedBiz.id);
        resolvedBusinessName = String(insertedBiz.business_name || preferredBusinessName);
      }
    }
  } catch {
    // fallback below if SQL schema hasn't been executed yet
  }

  if (!businessId) {
    businessId =
      (supaUser.app_metadata?.business_id as string | undefined) ||
      `tenant-${supaUser.id.slice(0, 8)}`;
  }

  // 2. Resolve super_admin role UUID
  const roleId = await resolveRoleIdForClient(client, 'super_admin');

  // 3. Upsert profile row linked 1:1 to auth.users(id) and business_id
  try {
    const { data: existingProfile } = await client
      .from('profiles')
      .select('id, business_id')
      .eq('id', supaUser.id)
      .maybeSingle();

    const isUuid = (val: string | null | undefined) =>
      Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim()));

    if (!existingProfile && isUuid(businessId)) {
      const { error: insertProfileErr } = await client.from('profiles').insert({
        id: supaUser.id,
        full_name: metadataName,
        email: cleanEmail,
        business_id: businessId,
        role_id: isUuid(roleId) ? roleId : null,
        account_status: 'active',
      });
      if (insertProfileErr) {
        console.warn('[provisionSuperAdminWorkspace] Unable to insert owner profile:', insertProfileErr.message);
      }
    } else if (existingProfile?.business_id) {
      businessId = String(existingProfile.business_id);
    }
  } catch {
    // non-fatal if profiles table hasn't been created yet
  }

  // 4. Sync localStorage tenant cache + tenants table
  ensureLocalTenantForBusiness({
    businessId,
    businessName: resolvedBusinessName,
    email: cleanEmail,
  });

  return {
    businessId,
    businessName: resolvedBusinessName,
    roleId,
  };
}

export function resolveAuthenticatedUserFromSupabaseUser(supaUser: User): AuthenticatedUser {
  const cleanEmail = (supaUser.email || '').trim().toLowerCase();
  const metadataName =
    (supaUser.user_metadata?.full_name as string | undefined)?.trim() ||
    (supaUser.user_metadata?.name as string | undefined)?.trim();

  const appMetaRole = (supaUser.app_metadata?.role as string | undefined)?.trim();
  const appMetaBiz = (supaUser.app_metadata?.business_id as string | undefined)?.trim();

  if (cleanEmail === 'admin@milecarepos.com') {
    const permissions = getAllSuperAdminPermissions();
    return {
      id: supaUser.id,
      name: metadataName || 'Platform Super Admin',
      email: cleanEmail,
      accountType: 'super_admin',
      role: 'Super Administrator',
      canonicalRole: 'super_admin',
      businessId: appMetaBiz || 'platform-global',
      tenantId: appMetaBiz || 'platform-global',
      branchId: 'global',
      permissions,
      defaultRoute: 'dashboard',
      accountStatus: 'active',
      authProvider: 'supabase',
    };
  }

  const tenants = getTenants();

  // Check cached staff list by exact id or email
  for (const tenant of tenants) {
    const employees = getEmployees(tenant.id);
    const foundEmp = employees.find(
      (e) => e.id === supaUser.id || e.email.trim().toLowerCase() === cleanEmail
    );
    if (foundEmp) {
      const canonicalRole = normalizeCanonicalRole(appMetaRole || foundEmp.position);
      const displayRole = formatDisplayRole(canonicalRole);
      const permissions = resolveEmployeeDuties(foundEmp);
      return {
        id: supaUser.id,
        name: metadataName || foundEmp.name,
        email: cleanEmail,
        accountType: resolveAccountTypeForRole(canonicalRole, false),
        role: displayRole,
        canonicalRole,
        businessId: appMetaBiz || tenant.id,
        tenantId: appMetaBiz || tenant.id,
        branchId: foundEmp.branchId,
        permissions,
        customDuties: foundEmp.customDuties || [],
        defaultRoute: resolveLandingTabForRole(canonicalRole, permissions),
        accountStatus: normalizeAccountStatus(foundEmp.status),
        authProvider: 'supabase',
      };
    }
  }

  // If server-stamped app_metadata specifies a staff role, never escalate to super_admin
  if (appMetaRole && normalizeCanonicalRole(appMetaRole) !== 'super_admin') {
    const canonicalRole = normalizeCanonicalRole(appMetaRole);
    const displayRole = formatDisplayRole(canonicalRole);
    const permissions = getDefaultDutiesForRole(displayRole);
    const fallbackBizId = appMetaBiz || tenants[0]?.id || 't-1';
    return {
      id: supaUser.id,
      name: metadataName || cleanEmail.split('@')[0] || displayRole,
      email: cleanEmail,
      accountType: 'staff',
      role: displayRole,
      canonicalRole,
      businessId: fallbackBizId,
      tenantId: fallbackBizId,
      branchId: 'b-1',
      permissions,
      defaultRoute: resolveLandingTabForRole(canonicalRole, permissions),
      accountStatus: 'active',
      authProvider: 'supabase',
    };
  }

  const matchedOwnerTenant = tenants.find((t) => t.email.trim().toLowerCase() === cleanEmail);
  const businessId = appMetaBiz || matchedOwnerTenant?.id || `tenant-${supaUser.id.slice(0, 8)}`;
  if (!matchedOwnerTenant) {
    ensureLocalTenantForBusiness({
      businessId,
      businessName:
        (supaUser.user_metadata?.business_name as string | undefined)?.trim() ||
        (metadataName ? `${metadataName}'s Business` : `${cleanEmail.split('@')[0]}'s Business`),
      email: cleanEmail,
    });
  }

  const adminPerms = getAllSuperAdminPermissions();
  return {
    id: supaUser.id,
    name: metadataName || cleanEmail.split('@')[0] || 'Super Administrator',
    email: cleanEmail,
    accountType: 'super_admin',
    role: 'Super Administrator',
    canonicalRole: 'super_admin',
    businessId,
    tenantId: businessId,
    branchId: 'all',
    permissions: adminPerms,
    defaultRoute: 'dashboard',
    accountStatus: 'active',
    authProvider: 'supabase',
  };
}

export async function hydrateAuthenticatedUserFromDatabase(
  client: SupabaseClient,
  supaUser: User,
  options?: { allowOwnerProvision?: boolean; businessName?: string }
): Promise<{
  ok: boolean;
  user?: AuthenticatedUser;
  error?: string;
  errorCode?: 'inactive' | 'missing_profile';
}> {
  const cleanEmail = (supaUser.email || '').trim().toLowerCase();
  const metadataName =
    (supaUser.user_metadata?.full_name as string | undefined)?.trim() ||
    (supaUser.user_metadata?.name as string | undefined)?.trim();

  // 1. Fetch real profile row from public.profiles
  const { data: profile, error: profileErr } = await client
    .from('profiles')
    .select('id, full_name, email, phone, business_id, role_id, account_status')
    .eq('id', supaUser.id)
    .maybeSingle();

  const schemaMissing =
    profileErr &&
    (profileErr.code === '42P01' ||
      profileErr.code === 'PGRST205' ||
      profileErr.message.toLowerCase().includes('does not exist'));

  if (schemaMissing) {
    return {
      ok: true,
      user: resolveAuthenticatedUserFromSupabaseUser(supaUser),
    };
  }

  // Never sign out the user on transient network or postgrest errors when reading profile
  if (profileErr && !profile) {
    return {
      ok: true,
      user: resolveAuthenticatedUserFromSupabaseUser(supaUser),
    };
  }

  if (profile) {
    const accountStatus = normalizeAccountStatus(profile.account_status);
    if (accountStatus !== 'active') {
      await client.auth.signOut().catch(() => undefined);
      return {
        ok: false,
        errorCode: 'inactive',
        error: 'Your account is inactive or suspended. Please contact your Super Administrator.',
      };
    }

    const businessId = String(profile.business_id || '');
    let businessName = '';
    let isOwner = false;

    if (businessId) {
      const { data: bizRow } = await client
        .from('businesses')
        .select('id, business_name, owner_id')
        .eq('id', businessId)
        .maybeSingle();
      if (bizRow) {
        businessName = String(bizRow.business_name || '');
        isOwner = bizRow.owner_id === supaUser.id;
      }
    }

    // Resolve role_name from public.roles
    let roleNameRaw = profile.role_id ? String(profile.role_id) : '';
    if (profile.role_id) {
      const { data: roleRow } = await client
        .from('roles')
        .select('id, role_name')
        .eq('id', profile.role_id)
        .maybeSingle();
      if (roleRow?.role_name) {
        roleNameRaw = String(roleRow.role_name);
      }
    }

    const canonicalRole = normalizeCanonicalRole(
      roleNameRaw || (supaUser.app_metadata?.role as string | undefined) || (isOwner ? 'super_admin' : 'cashier')
    );
    const displayRole = formatDisplayRole(canonicalRole);

    // Resolve permissions from user_permissions and role_permissions
    const permSet = new Set<string>();
    try {
      const [userPermsRes, rolePermsRes] = await Promise.all([
        client
          .from('user_permissions')
          .select('permission_id, permissions(permission_name)')
          .eq('user_id', supaUser.id),
        profile.role_id
          ? client
              .from('role_permissions')
              .select('permission_id, permissions(permission_name)')
              .eq('role_id', profile.role_id)
          : Promise.resolve({ data: null }),
      ]);

      for (const row of (userPermsRes?.data || []) as Array<Record<string, unknown>>) {
        const permObj = row.permissions as { permission_name?: string } | Array<{ permission_name?: string }> | null;
        const permName = Array.isArray(permObj) ? permObj[0]?.permission_name : permObj?.permission_name;
        if (permName) permSet.add(permName);
      }
      for (const row of (rolePermsRes?.data || []) as Array<Record<string, unknown>>) {
        const permObj = row.permissions as { permission_name?: string } | Array<{ permission_name?: string }> | null;
        const permName = Array.isArray(permObj) ? permObj[0]?.permission_name : permObj?.permission_name;
        if (permName) permSet.add(permName);
      }
    } catch {
      // ignore if permissions joins unavailable
    }

    // Also pull customDuties / branchId from employees table if present
    let branchId = canonicalRole === 'super_admin' ? 'all' : 'b-1';
    let customDuties: string[] = [];
    try {
      const { data: empRow } = await client
        .from('employees')
        .select('branch_id, duties, custom_duties')
        .eq('id', supaUser.id)
        .maybeSingle();
      if (empRow) {
        if (empRow.branch_id) branchId = String(empRow.branch_id);
        if (Array.isArray(empRow.custom_duties)) customDuties = empRow.custom_duties;
        if (permSet.size === 0 && Array.isArray(empRow.duties)) {
          for (const d of empRow.duties) {
            if (typeof d === 'string' && d.trim()) permSet.add(d.trim());
          }
        }
      }
    } catch {
      // ignore
    }

    if (businessId) {
      ensureLocalTenantForBusiness({
        businessId,
        businessName,
        email: cleanEmail,
      });
    }

    const permissions =
      canonicalRole === 'super_admin'
        ? getAllSuperAdminPermissions()
        : permSet.size > 0
        ? Array.from(permSet)
        : getDefaultDutiesForRole(displayRole);

    return {
      ok: true,
      user: {
        id: supaUser.id,
        name: String(profile.full_name || metadataName || cleanEmail.split('@')[0]),
        email: cleanEmail,
        accountType: resolveAccountTypeForRole(canonicalRole, isOwner),
        role: displayRole,
        canonicalRole,
        businessId,
        tenantId: businessId,
        branchId,
        permissions,
        customDuties,
        defaultRoute: resolveLandingTabForRole(canonicalRole, permissions),
        accountStatus: 'active',
        authProvider: 'supabase',
      },
    };
  }

  // 2. No profile row found yet. Check if user explicitly owns a businesses row or is a confirmed super_admin signup
  const { data: ownedBiz } = await client
    .from('businesses')
    .select('id, business_name')
    .eq('owner_id', supaUser.id)
    .limit(1)
    .maybeSingle();

  const isSuperAdminSignup =
    Boolean(ownedBiz) ||
    Boolean(options?.allowOwnerProvision) ||
    supaUser.user_metadata?.signup_type === 'super_admin' ||
    cleanEmail === 'admin@milecarepos.com';

  if (isSuperAdminSignup) {
    const provisioned = await provisionSuperAdminWorkspace(
      client,
      supaUser,
      options?.businessName || (ownedBiz?.business_name as string | undefined)
    );
    const permissions = getAllSuperAdminPermissions();
    return {
      ok: true,
      user: {
        id: supaUser.id,
        name: metadataName || cleanEmail.split('@')[0] || 'Super Administrator',
        email: cleanEmail,
        accountType: 'super_admin',
        role: 'Super Administrator',
        canonicalRole: 'super_admin',
        businessId: provisioned.businessId,
        tenantId: provisioned.businessId,
        branchId: 'all',
        permissions,
        defaultRoute: 'dashboard',
        accountStatus: 'active',
        authProvider: 'supabase',
      },
    };
  }

  // 3. Check if server-stamped app_metadata links them as staff (safe fallback if profile sync lagged)
  const appMetaRole = (supaUser.app_metadata?.role as string | undefined)?.trim();
  const appMetaBiz = (supaUser.app_metadata?.business_id as string | undefined)?.trim();
  if (appMetaRole && appMetaBiz) {
    const canonicalRole = normalizeCanonicalRole(appMetaRole);
    const displayRole = formatDisplayRole(canonicalRole);
    const permissions = getDefaultDutiesForRole(displayRole);
    return {
      ok: true,
      user: {
        id: supaUser.id,
        name: metadataName || cleanEmail.split('@')[0] || displayRole,
        email: cleanEmail,
        accountType: resolveAccountTypeForRole(canonicalRole, false),
        role: displayRole,
        canonicalRole,
        businessId: appMetaBiz,
        tenantId: appMetaBiz,
        branchId: 'b-1',
        permissions,
        defaultRoute: resolveLandingTabForRole(canonicalRole, permissions),
        accountStatus: 'active',
        authProvider: 'supabase',
      },
    };
  }

  // 4. Missing profile for non-owner auth account — fail closed without granting unauthorized access
  await client.auth.signOut().catch(() => undefined);
  return {
    ok: false,
    errorCode: 'missing_profile',
    error:
      'Your email and password verified, but your profile is not yet linked to a business. Ask your Super Administrator to recreate or update your staff profile.',
  };
}

export async function signInWithSupabaseAuth(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  user?: AuthenticatedUser;
  error?: string;
  errorCode?: 'inactive' | 'missing_profile';
}> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: 'Supabase Authentication is not configured. Please check environment variables.',
    };
  }

  const validation = validateSignInInput({ email, password });
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Unable to initialize Supabase Authentication client.' };
  }

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: validation.normalizedEmail,
      password,
    });

    if (error || !data.user || !data.session) {
      return {
        ok: false,
        error: normalizeSupabaseAuthError(error?.message, 'signin'),
      };
    }

    const hydrated = await hydrateAuthenticatedUserFromDatabase(client, data.user);
    if (!hydrated.ok || !hydrated.user) {
      return {
        ok: false,
        errorCode: hydrated.errorCode,
        error: hydrated.error || 'Unable to load your user profile.',
      };
    }

    // Legacy local employee status guard
    const tenants = getTenants();
    for (const t of tenants) {
      const emps = getEmployees(t.id);
      const matchedEmp = emps.find(
        (e) => e.email.trim().toLowerCase() === hydrated.user!.email.toLowerCase()
      );
      if (matchedEmp && (matchedEmp.status === 'inactive' || matchedEmp.status === 'suspended')) {
        await client.auth.signOut();
        return {
          ok: false,
          errorCode: 'inactive',
          error: 'Your staff account is inactive or suspended. Please contact the Super Administrator.',
        };
      }
    }

    return {
      ok: true,
      user: hydrated.user,
    };
  } catch (err) {
    return {
      ok: false,
      error: normalizeSupabaseAuthError(err instanceof Error ? err.message : null, 'signin'),
    };
  }
}

export async function signUpWithSupabaseAuth(
  email: string,
  password: string,
  fullName: string,
  confirmPassword?: string,
  businessName?: string
): Promise<{
  ok: boolean;
  user?: AuthenticatedUser;
  needsEmailConfirmation?: boolean;
  email?: string;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: 'Supabase Authentication is not configured. Please check environment variables.',
    };
  }

  const validation = validateSignUpInput({
    fullName,
    email,
    password,
    confirmPassword,
  });
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Unable to initialize Supabase Authentication client.' };
  }

  const cleanBusinessName = (businessName || '').trim() || `${fullName.trim()}'s Business`;

  try {
    const { data, error } = await client.auth.signUp({
      email: validation.normalizedEmail,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role: 'super_admin',
          signup_type: 'super_admin',
          business_name: cleanBusinessName,
        },
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });

    if (error) {
      return {
        ok: false,
        error: normalizeSupabaseAuthError(error.message, 'signup'),
      };
    }

    // Supabase returns a user with empty identities[] when email already exists and confirmation is on
    if (isDuplicateSignUpResponse(data)) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please sign in instead.',
      };
    }

    if (data.user && !data.session) {
      return {
        ok: true,
        needsEmailConfirmation: true,
        email: validation.normalizedEmail,
      };
    }

    if (data.user && data.session) {
      const hydrated = await hydrateAuthenticatedUserFromDatabase(client, data.user, {
        allowOwnerProvision: true,
        businessName: cleanBusinessName,
      });
      if (!hydrated.ok || !hydrated.user) {
        return {
          ok: false,
          error: hydrated.error || 'Unable to provision business profile.',
        };
      }
      return {
        ok: true,
        user: hydrated.user,
      };
    }

    return { ok: false, error: 'Unable to complete registration. Please try again.' };
  } catch (err) {
    return {
      ok: false,
      error: normalizeSupabaseAuthError(err instanceof Error ? err.message : null, 'signup'),
    };
  }
}

export async function sendSupabasePasswordReset(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const emailCheck = validateEmailFormat(email);
  if (!emailCheck.valid) {
    return { ok: false, error: emailCheck.error };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase Authentication is not configured.' };
  }

  try {
    const { error } = await client.auth.resetPasswordForEmail(emailCheck.normalizedEmail, {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (error) {
      return { ok: false, error: normalizeSupabaseAuthError(error.message, 'reset') };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: normalizeSupabaseAuthError(err instanceof Error ? err.message : null, 'reset'),
    };
  }
}

export async function signInWithSupabaseGoogle(): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase Authentication is not configured.' };
  }
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/dashboard` : undefined,
    },
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

let inFlightRefreshPromise: Promise<AuthSessionSnapshot | null> | null = null;

async function refreshSupabaseSessionSingleFlight(
  client: SupabaseClient
): Promise<AuthSessionSnapshot | null> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    const { data, error } = await client.auth.refreshSession();
    if (error) {
      throw new Error(error.message || 'Session refresh rejected');
    }
    if (!data?.session?.access_token) {
      return null;
    }
    return {
      accessToken: data.session.access_token,
      expiresAtSec: data.session.expires_at ?? null,
      userId: data.session.user?.id ?? null,
    };
  })().finally(() => {
    inFlightRefreshPromise = null;
  });

  return inFlightRefreshPromise;
}

export async function getValidSupabaseAccessToken(
  forceRefresh = false
): Promise<AccessTokenResolution> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      refreshed: false,
      requiresReauth: true,
      error: 'Supabase Authentication is not configured.',
    };
  }

  return resolveValidAccessToken(
    {
      getSession: async () => {
        const { data, error } = await client.auth.getSession();
        if (error || !data?.session) return null;
        return {
          accessToken: data.session.access_token,
          expiresAtSec: data.session.expires_at ?? null,
          userId: data.session.user?.id ?? null,
        };
      },
      refreshSession: () => refreshSupabaseSessionSingleFlight(client),
    },
    { forceRefresh }
  );
}

export async function authenticatedSupabaseApiFetch(
  url: string,
  init: RequestInit = {}
): Promise<{
  response?: Response;
  tokenError?: string;
  requiresReauth?: boolean;
  retried: boolean;
}> {
  return fetchWithAutoTokenRefresh({
    getAccessToken: (forceRefresh) => getValidSupabaseAccessToken(Boolean(forceRefresh)),
    executeRequest: async (accessToken) => {
      const headers = new Headers(init.headers || {});
      headers.set('Authorization', `Bearer ${accessToken}`);
      if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, {
        ...init,
        headers,
      });
    },
  });
}

export async function authenticatedSupabaseEdgeFunctionFetch(
  functionName: string,
  body: Record<string, unknown>
): Promise<{
  response?: Response;
  tokenError?: string;
  requiresReauth?: boolean;
  retried: boolean;
}> {
  const { url, anonKey } = getSupabasePublicEndpointCredentials();
  const cleanBaseUrl = url.replace(/\/+$/, '');
  const cleanFn = functionName.replace(/^\/+/, '');
  const endpointUrl = `${cleanBaseUrl}/functions/v1/${cleanFn}`;

  return fetchWithAutoTokenRefresh({
    getAccessToken: (forceRefresh) => getValidSupabaseAccessToken(Boolean(forceRefresh)),
    executeRequest: async (accessToken) =>
      fetch(endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
      }),
  });
}

export async function getExistingSupabaseSessionUser(): Promise<AuthenticatedUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const tokenRes = await getValidSupabaseAccessToken(false);
    if (!tokenRes.ok || !tokenRes.accessToken) {
      return null;
    }

    const { data: userData, error: userErr } = await client.auth.getUser(tokenRes.accessToken);
    let supaUser = userData?.user || null;

    if (userErr || !supaUser) {
      const retryTokenRes = await getValidSupabaseAccessToken(true);
      if (!retryTokenRes.ok || !retryTokenRes.accessToken) {
        return null;
      }
      const retryUserRes = await client.auth.getUser(retryTokenRes.accessToken);
      if (retryUserRes.error || !retryUserRes.data?.user) {
        return null;
      }
      supaUser = retryUserRes.data.user;
    }

    if (!supaUser || !supaUser.email) return null;
    const hydrated = await hydrateAuthenticatedUserFromDatabase(client, supaUser);
    return hydrated.ok && hydrated.user ? hydrated.user : null;
  } catch {
    return null;
  }
}

export function subscribeToSupabaseAuthChanges(
  onUserChange: (user: AuthenticatedUser | null, event: string) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => undefined;
  }

  const { data } = client.auth.onAuthStateChange((event, session) => {
    const supaUser = session?.user;
    if (supaUser && supaUser.email) {
      hydrateAuthenticatedUserFromDatabase(client, supaUser)
        .then((res) => {
          if (res.ok && res.user) {
            onUserChange(res.user, event);
          } else if (res.errorCode === 'inactive' || res.errorCode === 'missing_profile') {
            onUserChange(null, event);
          }
        })
        .catch(() => {
          if (event === 'SIGNED_OUT') {
            onUserChange(null, event);
          }
        });
    } else if (event === 'SIGNED_OUT' || String(event) === 'USER_DELETED') {
      onUserChange(null, event);
    }
  });

  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signOutSupabaseAuth(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}
