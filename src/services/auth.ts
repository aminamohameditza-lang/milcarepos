import { getTenants, getEmployees } from './db';
import { resolveEmployeeDuties } from '../utils/staffDuties';
import { getSupabaseClient } from './supabaseClient';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  accountType: 'super_admin' | 'business_owner' | 'staff';
  role: string;
  tenantId: string;
  branchId: string;
  permissions: string[];
  customDuties?: string[];
  authProvider?: 'local' | 'supabase';
}

export function resolveAuthenticatedUserByEmail(
  email: string,
  options?: { overrideId?: string; overrideName?: string; authProvider?: 'local' | 'supabase' }
): AuthenticatedUser {
  const cleanEmail = email.trim().toLowerCase();
  const provider = options?.authProvider || 'local';

  // 1. Check if Super Administrator
  if (cleanEmail.includes('superadmin') || cleanEmail === 'admin@milecarepos.com' || cleanEmail === 'admin@milemarket.com') {
    return {
      id: options?.overrideId || 'sa-01',
      name: options?.overrideName || 'Platform Super Admin',
      email: cleanEmail,
      accountType: 'super_admin',
      role: 'Super Administrator',
      tenantId: 'platform-global',
      branchId: 'global',
      permissions: ['all_tenants', 'platform_settings', 'billing', 'audit_logs'],
      authProvider: provider,
    };
  }

  // 2. Check if Business Owner (explicit owner emails or tenant email match)
  const tenants = getTenants();
  const matchedOwnerTenant = tenants.find((t) => t.email.toLowerCase() === cleanEmail);
  if (
    matchedOwnerTenant ||
    cleanEmail.includes('amina') ||
    cleanEmail.includes('owner') ||
    cleanEmail.includes('baraka')
  ) {
    return {
      id: options?.overrideId || 'owner-01',
      name: options?.overrideName || 'AMINA MOHAMEDI',
      email: cleanEmail,
      accountType: 'business_owner',
      role: 'General Manager',
      tenantId: matchedOwnerTenant?.id || tenants[0]?.id || 't-1',
      branchId: 'all',
      permissions: ['all_modules', 'manage_staff', 'view_financials', 'approve_discounts', 'manage_branches'],
      authProvider: provider,
    };
  }

  // 3. Check registered Staff / Employees in DB (supports custom duties assigned by Super Admin)
  for (const tenant of tenants) {
    const employees = getEmployees(tenant.id);
    const foundEmp = employees.find((e) => {
      const empEmail = e.email.toLowerCase();
      if (empEmail === cleanEmail) return true;
      if ((cleanEmail === 'neema@milecarepos.co.tz' || cleanEmail === 'neema@milemarket.co.tz') && (empEmail === 'neema@dukakuu.co.tz' || empEmail === 'neema@milemarket.co.tz')) return true;
      if ((cleanEmail === 'keeper@milecarepos.co.tz' || cleanEmail === 'keeper@milemarket.co.tz') && e.position.toLowerCase().includes('keeper')) return true;
      return false;
    });

    if (foundEmp) {
      return {
        id: foundEmp.id,
        name: options?.overrideName || foundEmp.name,
        email: foundEmp.email,
        accountType: 'staff',
        role: foundEmp.position,
        tenantId: tenant.id,
        branchId: foundEmp.branchId,
        permissions: resolveEmployeeDuties(foundEmp),
        customDuties: foundEmp.customDuties || [],
        authProvider: provider,
      };
    }
  }

  // Default fallback for quick-test Cashier Neema
  if (cleanEmail.includes('neema') || cleanEmail.includes('cashier')) {
    return {
      id: options?.overrideId || 'emp-cashier-1',
      name: options?.overrideName || 'Neema Kassim',
      email: cleanEmail,
      accountType: 'staff',
      role: 'Cashier',
      tenantId: 't-1',
      branchId: 'b-1',
      permissions: ['dashboard', 'pos', 'sync'],
      customDuties: [],
      authProvider: provider,
    };
  }

  if (cleanEmail.includes('keeper') || cleanEmail.includes('juma')) {
    return {
      id: options?.overrideId || 'emp-keeper-1',
      name: options?.overrideName || 'Juma Ally',
      email: cleanEmail,
      accountType: 'staff',
      role: 'Store Keeper',
      tenantId: 't-1',
      branchId: 'b-1',
      permissions: ['dashboard', 'inventory', 'sync'],
      customDuties: [],
      authProvider: provider,
    };
  }

  // Registered Supabase business owner / creator defaults to General Manager for their workspace
  if (provider === 'supabase') {
    return {
      id: options?.overrideId || `sb-${Date.now()}`,
      name: options?.overrideName || cleanEmail.split('@')[0] || 'Business Owner',
      email: cleanEmail,
      accountType: 'business_owner',
      role: 'General Manager',
      tenantId: tenants[0]?.id || 't-1',
      branchId: 'all',
      permissions: ['all_modules', 'manage_staff', 'view_financials', 'approve_discounts', 'manage_branches'],
      authProvider: 'supabase',
    };
  }

  // Default generic local staff account
  return {
    id: options?.overrideId || 'emp-default',
    name: options?.overrideName || 'Staff Member',
    email: cleanEmail,
    accountType: 'staff',
    role: 'Sales Person',
    tenantId: 't-1',
    branchId: 'b-1',
    permissions: ['dashboard', 'pos', 'crm', 'sync'],
    customDuties: [],
    authProvider: 'local',
  };
}

export function authenticateUser(email: string, _password?: string): AuthenticatedUser {
  return resolveAuthenticatedUserByEmail(email, { authProvider: 'local' });
}

export async function signInWithSupabaseAuth(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: AuthenticatedUser; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    return {
      ok: false,
      error: error?.message || 'Invalid email or password.',
    };
  }

  const fullName =
    (data.user.user_metadata?.full_name as string | undefined) ||
    (data.user.user_metadata?.name as string | undefined);

  return {
    ok: true,
    user: resolveAuthenticatedUserByEmail(data.user.email || email, {
      overrideId: data.user.id,
      overrideName: fullName,
      authProvider: 'supabase',
    }),
  };
}

export async function signUpWithSupabaseAuth(
  email: string,
  password: string,
  fullName: string
): Promise<{
  ok: boolean;
  user?: AuthenticatedUser;
  needsEmailConfirmation?: boolean;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        full_name: fullName.trim(),
      },
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (data.user && !data.session) {
    return {
      ok: true,
      needsEmailConfirmation: true,
    };
  }

  if (data.user && data.session) {
    return {
      ok: true,
      user: resolveAuthenticatedUserByEmail(data.user.email || email, {
        overrideId: data.user.id,
        overrideName: fullName.trim() || undefined,
        authProvider: 'supabase',
      }),
    };
  }

  return { ok: false, error: 'Unable to complete registration.' };
}

export async function sendSupabasePasswordReset(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function signInWithSupabaseGoogle(): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function getExistingSupabaseSessionUser(): Promise<AuthenticatedUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    const supaUser = data?.session?.user;
    if (!supaUser || !supaUser.email) return null;
    const fullName =
      (supaUser.user_metadata?.full_name as string | undefined) ||
      (supaUser.user_metadata?.name as string | undefined);
    return resolveAuthenticatedUserByEmail(supaUser.email, {
      overrideId: supaUser.id,
      overrideName: fullName,
      authProvider: 'supabase',
    });
  } catch {
    return null;
  }
}

export async function signOutSupabaseAuth(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch {
    // Non-fatal
  }
}
