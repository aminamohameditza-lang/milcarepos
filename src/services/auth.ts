import type { User } from '@supabase/supabase-js';
import { getTenants, getEmployees, saveTenant } from './db';
import { resolveEmployeeDuties } from '../utils/staffDuties';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import {
  validateSignInInput,
  validateSignUpInput,
  validateEmailFormat,
  isDuplicateSignUpResponse,
  normalizeSupabaseAuthError,
} from '../utils/authValidation';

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
  authProvider: 'supabase';
}

export function resolveAuthenticatedUserFromSupabaseUser(supaUser: User): AuthenticatedUser {
  const cleanEmail = (supaUser.email || '').trim().toLowerCase();
  const metadataName =
    (supaUser.user_metadata?.full_name as string | undefined)?.trim() ||
    (supaUser.user_metadata?.name as string | undefined)?.trim();

  const tenants = getTenants();

  // 1. Exact platform super-admin account check
  if (cleanEmail === 'admin@milecarepos.com') {
    return {
      id: supaUser.id,
      name: metadataName || 'Platform Super Admin',
      email: cleanEmail,
      accountType: 'super_admin',
      role: 'Super Administrator',
      tenantId: 'platform-global',
      branchId: 'global',
      permissions: ['all_tenants', 'platform_settings', 'billing', 'audit_logs'],
      authProvider: 'supabase',
    };
  }

  // 2. Exact match against registered staff/employee emails in active tenants
  for (const tenant of tenants) {
    const employees = getEmployees(tenant.id);
    const foundEmp = employees.find((e) => e.email.trim().toLowerCase() === cleanEmail);
    if (foundEmp) {
      return {
        id: supaUser.id,
        name: metadataName || foundEmp.name,
        email: cleanEmail,
        accountType: 'staff',
        role: foundEmp.position,
        tenantId: tenant.id,
        branchId: foundEmp.branchId,
        permissions: resolveEmployeeDuties(foundEmp),
        customDuties: foundEmp.customDuties || [],
        authProvider: 'supabase',
      };
    }
  }

  // 3. Match against tenant owner email or automatically provision new independent business for Super Administrator
  let matchedOwnerTenant = tenants.find((t) => t.email.trim().toLowerCase() === cleanEmail);
  if (!matchedOwnerTenant) {
    const newTenantId = `tenant-${supaUser.id.slice(0, 8)}`;
    const businessName = metadataName ? `${metadataName}'s Business` : `${cleanEmail.split('@')[0]}'s Business`;
    const newTenant = {
      id: newTenantId,
      name: businessName,
      slug: `${cleanEmail.split('@')[0].replace(/[^a-z0-9]/g, '')}-${supaUser.id.slice(0, 4)}`,
      businessType: 'retail' as const,
      currency: 'TZS' as const,
      taxRate: 18,
      language: 'en' as const,
      phone: '+255 700 000 000',
      email: cleanEmail,
      address: 'Main Branch, City Center',
      subscriptionPlan: 'professional' as const,
      createdAt: new Date().toISOString(),
    };
    saveTenant(newTenant);
    matchedOwnerTenant = newTenant;
  }

  return {
    id: supaUser.id,
    name: metadataName || cleanEmail.split('@')[0] || 'Super Administrator',
    email: cleanEmail,
    accountType: 'super_admin',
    role: 'Super Administrator',
    tenantId: matchedOwnerTenant.id,
    branchId: 'all',
    permissions: [
      'all_modules',
      'manage_staff',
      'view_financials',
      'approve_discounts',
      'manage_branches',
      'manage_products',
      'manage_inventory',
      'manage_customers',
      'manage_suppliers',
      'manage_expenses',
      'view_reports',
      'manage_settings',
      'all',
    ],
    authProvider: 'supabase',
  };
}

export async function signInWithSupabaseAuth(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: AuthenticatedUser; error?: string }> {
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

    const authUser = resolveAuthenticatedUserFromSupabaseUser(data.user);
    const tenants = getTenants();
    for (const t of tenants) {
      const emps = getEmployees(t.id);
      const matchedEmp = emps.find(e => e.email.trim().toLowerCase() === authUser.email.toLowerCase());
      if (matchedEmp && (matchedEmp.status === 'inactive' || matchedEmp.status === 'suspended')) {
        await client.auth.signOut();
        return {
          ok: false,
          error: 'Your staff account is inactive or suspended. Please contact the Super Administrator.',
        };
      }
    }

    return {
      ok: true,
      user: authUser,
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
  confirmPassword?: string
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

  try {
    const { data, error } = await client.auth.signUp({
      email: validation.normalizedEmail,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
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
      return {
        ok: true,
        user: resolveAuthenticatedUserFromSupabaseUser(data.user),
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

export async function getExistingSupabaseSessionUser(): Promise<AuthenticatedUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return null;
    const supaUser = data?.session?.user;
    if (!supaUser || !supaUser.email) return null;
    return resolveAuthenticatedUserFromSupabaseUser(supaUser);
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
      onUserChange(resolveAuthenticatedUserFromSupabaseUser(supaUser), event);
    } else {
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
