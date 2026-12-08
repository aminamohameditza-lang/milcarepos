import { getDefaultDutiesForRole } from './staffDuties.ts';

export type CanonicalRole =
  | 'super_admin'
  | 'manager'
  | 'cashier'
  | 'accountant'
  | 'storekeeper'
  | 'salesperson';

export type AccountStatus = 'active' | 'inactive' | 'suspended';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeCanonicalRole(rawRole: string | undefined | null): CanonicalRole {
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
  if (lower.includes('manager')) {
    return 'manager';
  }
  if (lower.includes('accountant') || lower.includes('finance')) {
    return 'accountant';
  }
  if (lower.includes('store') || lower.includes('keeper')) {
    return 'storekeeper';
  }
  if (lower.includes('sales')) {
    return 'salesperson';
  }
  if (lower.includes('cashier')) {
    return 'cashier';
  }
  return 'cashier';
}

export function formatDisplayRole(role: string | undefined | null): string {
  const canonical = normalizeCanonicalRole(role);
  switch (canonical) {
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

export function resolveAccountTypeForRole(
  role: string | undefined | null,
  isOwner = false
): 'super_admin' | 'business_owner' | 'staff' {
  if (isOwner) return 'super_admin';
  const canonical = normalizeCanonicalRole(role);
  if (canonical === 'super_admin') return 'super_admin';
  return 'staff';
}

export function resolveLandingTabForRole(
  role: string | undefined | null,
  permissions: string[]
): string {
  const canonical = normalizeCanonicalRole(role);
  const perms = new Set(permissions.map((p) => p.trim()));

  if (canonical === 'super_admin') {
    return 'dashboard';
  }
  if (canonical === 'cashier') {
    return perms.has('pos') ? 'pos' : 'dashboard';
  }
  if (canonical === 'storekeeper') {
    return perms.has('inventory') ? 'inventory' : 'dashboard';
  }
  if (canonical === 'salesperson') {
    if (perms.has('pos')) return 'pos';
    if (perms.has('crm')) return 'crm';
    return 'dashboard';
  }
  if (canonical === 'accountant') {
    return perms.has('reports') ? 'reports' : 'dashboard';
  }
  if (canonical === 'manager') {
    return 'dashboard';
  }
  return 'dashboard';
}

export function normalizeAccountStatus(rawStatus: string | undefined | null): AccountStatus {
  const lower = (rawStatus || 'active').trim().toLowerCase();
  if (lower === 'inactive' || lower === 'disabled') return 'inactive';
  if (lower === 'suspended' || lower === 'banned') return 'suspended';
  return 'active';
}

export interface ValidatedCreateStaffInput {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  canonicalRole: CanonicalRole;
  displayRole: string;
  permissions: string[];
  customDuties: string[];
  branchId: string;
  salary: number;
  accountStatus: AccountStatus;
  assignedBy: string;
}

export function validateCreateStaffPayload(rawBody: unknown):
  | { valid: true; data: ValidatedCreateStaffInput }
  | { valid: false; error: string } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;

  const fullName = String(body.fullName ?? body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const phone = String(body.phone ?? '').trim();
  const rawRole = String(body.role ?? body.position ?? 'cashier').trim();
  const canonicalRole = normalizeCanonicalRole(rawRole);
  const displayRole = formatDisplayRole(canonicalRole);
  const branchId = String(body.branchId ?? 'b-1').trim() || 'b-1';
  const salaryNum = Number(body.salary);
  const salary = Number.isFinite(salaryNum) && salaryNum >= 0 ? salaryNum : 0;
  const accountStatus = normalizeAccountStatus(
    typeof body.accountStatus === 'string'
      ? body.accountStatus
      : typeof body.status === 'string'
      ? body.status
      : 'active'
  );
  const assignedBy = String(body.assignedBy ?? 'Super Administrator').trim() || 'Super Administrator';

  if (fullName.length < 2) {
    return { valid: false, error: 'Staff full name must be at least 2 characters.' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { valid: false, error: 'A valid staff email address is required.' };
  }
  if (!password || password.length < 6) {
    return { valid: false, error: 'Staff password must be at least 6 characters.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Staff password must be 128 characters or fewer.' };
  }

  const rawPerms = Array.isArray(body.permissions)
    ? body.permissions
    : Array.isArray(body.duties)
    ? body.duties
    : getDefaultDutiesForRole(displayRole);

  const permissions = Array.from(
    new Set(
      rawPerms
        .map((p) => String(p || '').trim())
        .filter((p) => p.length > 0)
    )
  );

  const customDuties = Array.isArray(body.customDuties)
    ? Array.from(
        new Set(
          body.customDuties
            .map((d) => String(d || '').trim())
            .filter((d) => d.length > 0)
        )
      )
    : [];

  return {
    valid: true,
    data: {
      fullName,
      email,
      password,
      phone,
      canonicalRole,
      displayRole,
      permissions: permissions.length > 0 ? permissions : getDefaultDutiesForRole(displayRole),
      customDuties,
      branchId,
      salary,
      accountStatus,
      assignedBy,
    },
  };
}

export interface ValidatedUpdateStaffInput {
  userId: string;
  fullName?: string;
  phone?: string;
  canonicalRole?: CanonicalRole;
  displayRole?: string;
  permissions?: string[];
  customDuties?: string[];
  branchId?: string;
  salary?: number;
  accountStatus?: AccountStatus;
  assignedBy: string;
}

export function validateUpdateStaffPayload(rawBody: unknown):
  | { valid: true; data: ValidatedUpdateStaffInput }
  | { valid: false; error: string } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const userId = String(body.userId ?? body.id ?? '').trim();
  if (!userId) {
    return { valid: false, error: 'Staff userId is required.' };
  }

  const out: ValidatedUpdateStaffInput = {
    userId,
    assignedBy: String(body.assignedBy ?? 'Super Administrator').trim() || 'Super Administrator',
  };

  if (body.fullName !== undefined || body.name !== undefined) {
    const fn = String(body.fullName ?? body.name ?? '').trim();
    if (fn.length < 2) {
      return { valid: false, error: 'Staff full name must be at least 2 characters.' };
    }
    out.fullName = fn;
  }

  if (body.phone !== undefined) {
    out.phone = String(body.phone ?? '').trim();
  }

  if (body.role !== undefined || body.position !== undefined) {
    const rawRole = String(body.role ?? body.position ?? '').trim();
    if (rawRole) {
      out.canonicalRole = normalizeCanonicalRole(rawRole);
      out.displayRole = formatDisplayRole(out.canonicalRole);
    }
  }

  if (Array.isArray(body.permissions) || Array.isArray(body.duties)) {
    const rawPerms = (Array.isArray(body.permissions) ? body.permissions : body.duties) as unknown[];
    out.permissions = Array.from(
      new Set(rawPerms.map((p) => String(p || '').trim()).filter((p) => p.length > 0))
    );
  }

  if (Array.isArray(body.customDuties)) {
    out.customDuties = Array.from(
      new Set(body.customDuties.map((d) => String(d || '').trim()).filter((d) => d.length > 0))
    );
  }

  if (body.branchId !== undefined) {
    const b = String(body.branchId ?? '').trim();
    if (b) out.branchId = b;
  }

  if (body.salary !== undefined) {
    const s = Number(body.salary);
    if (!Number.isFinite(s) || s < 0) {
      return { valid: false, error: 'Salary must be a valid non-negative number.' };
    }
    out.salary = s;
  }

  if (body.accountStatus !== undefined || body.status !== undefined) {
    out.accountStatus = normalizeAccountStatus(
      String(body.accountStatus ?? body.status ?? 'active')
    );
  }

  return { valid: true, data: out };
}

export function validateDeactivateStaffPayload(rawBody: unknown):
  | { valid: true; data: { userId: string; accountStatus: AccountStatus } }
  | { valid: false; error: string } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const userId = String(body.userId ?? body.id ?? '').trim();
  if (!userId) {
    return { valid: false, error: 'Staff userId is required.' };
  }

  const rawStatus = String(body.accountStatus ?? body.status ?? 'inactive').trim();
  const accountStatus = normalizeAccountStatus(rawStatus);
  return { valid: true, data: { userId, accountStatus } };
}

export function validateResetPasswordPayload(rawBody: unknown):
  | { valid: true; data: { userId: string; newPassword: string } }
  | { valid: false; error: string } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const userId = String(body.userId ?? body.id ?? '').trim();
  const newPassword = String(body.newPassword ?? body.password ?? '');

  if (!userId) {
    return { valid: false, error: 'Staff userId is required.' };
  }
  if (!newPassword || newPassword.length < 6) {
    return { valid: false, error: 'New password must be at least 6 characters.' };
  }
  if (newPassword.length > 128) {
    return { valid: false, error: 'New password must be 128 characters or fewer.' };
  }

  return { valid: true, data: { userId, newPassword } };
}

export function validateDeleteStaffPayload(rawBody: unknown):
  | { valid: true; data: { userId: string } }
  | { valid: false; error: string } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const userId = String(body.userId ?? body.id ?? '').trim();
  if (!userId) {
    return { valid: false, error: 'Staff userId is required.' };
  }
  return { valid: true, data: { userId } };
}

export interface CallerAuthVerificationInput {
  callerUserId: string;
  callerEmail?: string | null;
  profile?: {
    id?: string;
    business_id?: string | null;
    role_id?: string | null;
    role_name?: string | null;
    account_status?: string | null;
  } | null;
  ownedBusinessId?: string | null;
  ownedTenantId?: string | null;
  jwtRole?: string | null;
  jwtBusinessId?: string | null;
}

export type CallerAuthVerificationResult =
  | {
      authorized: true;
      businessId: string;
      callerUserId: string;
      callerRole: CanonicalRole;
    }
  | {
      authorized: false;
      status: 403;
      error: string;
    };

export function verifyCallerSuperAdminFromRecords(
  input: CallerAuthVerificationInput
): CallerAuthVerificationResult {
  const status = (input.profile?.account_status || 'active').toLowerCase();
  if (status === 'inactive' || status === 'suspended') {
    return {
      authorized: false,
      status: 403,
      error: 'Forbidden: Your administrator profile is inactive or suspended.',
    };
  }

  const email = (input.callerEmail || '').trim().toLowerCase();
  const resolvedRole = normalizeCanonicalRole(
    input.profile?.role_name || input.profile?.role_id || input.jwtRole || ''
  );

  const hasSuperRole =
    resolvedRole === 'super_admin' ||
    Boolean(input.ownedBusinessId) ||
    Boolean(input.ownedTenantId) ||
    email === 'admin@milecarepos.com';

  if (!hasSuperRole) {
    return {
      authorized: false,
      status: 403,
      error: 'Forbidden: Only an active Super Administrator can manage staff accounts.',
    };
  }

  const businessId =
    input.profile?.business_id ||
    input.ownedBusinessId ||
    input.ownedTenantId ||
    input.jwtBusinessId ||
    '';

  if (!businessId) {
    return {
      authorized: false,
      status: 403,
      error: 'Forbidden: No business_id is associated with your administrator profile.',
    };
  }

  return {
    authorized: true,
    businessId: String(businessId),
    callerUserId: input.callerUserId,
    callerRole: 'super_admin',
  };
}

export interface JwtTokenMetadata {
  wellFormed: boolean;
  alg: string | null;
  kid: string | null;
  sub: string | null;
  iss: string | null;
  issHost: string | null;
  expectedHost: string | null;
  issuerMismatch: boolean;
  expSec: number | null;
  isExpired: boolean;
  expiresInSec: number | null;
}

function decodeBase64UrlUtf8(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function inspectJwtTokenMeta(
  jwt: string | null | undefined,
  expectedSupabaseUrl?: string | null,
  nowMs = Date.now()
): JwtTokenMetadata {
  let expectedHost: string | null = null;
  if (expectedSupabaseUrl) {
    try {
      expectedHost = new URL(expectedSupabaseUrl.trim()).host.toLowerCase();
    } catch {
      expectedHost = null;
    }
  }

  const empty: JwtTokenMetadata = {
    wellFormed: false,
    alg: null,
    kid: null,
    sub: null,
    iss: null,
    issHost: null,
    expectedHost,
    issuerMismatch: false,
    expSec: null,
    isExpired: false,
    expiresInSec: null,
  };

  if (!jwt || typeof jwt !== 'string') return empty;
  const parts = jwt.trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return empty;
  }

  try {
    const header = JSON.parse(decodeBase64UrlUtf8(parts[0])) as Record<string, unknown>;
    const payload = JSON.parse(decodeBase64UrlUtf8(parts[1])) as Record<string, unknown>;
    if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') {
      return empty;
    }

    const iss = typeof payload.iss === 'string' ? payload.iss.trim() : null;
    let issHost: string | null = null;
    if (iss) {
      try {
        issHost = new URL(iss).host.toLowerCase();
      } catch {
        issHost = null;
      }
    }

    const expSec =
      typeof payload.exp === 'number' && Number.isFinite(payload.exp) && payload.exp > 0
        ? payload.exp
        : null;
    const nowSec = Math.floor(nowMs / 1000);
    const expiresInSec = expSec !== null ? expSec - nowSec : null;
    const isExpired = expSec !== null && expSec * 1000 <= nowMs;
    const issuerMismatch = Boolean(
      issHost && expectedHost && issHost !== expectedHost
    );

    return {
      wellFormed: true,
      alg: typeof header.alg === 'string' ? header.alg : null,
      kid: typeof header.kid === 'string' ? header.kid : null,
      sub: typeof payload.sub === 'string' ? payload.sub : null,
      iss,
      issHost,
      expectedHost,
      issuerMismatch,
      expSec,
      isExpired,
      expiresInSec,
    };
  } catch {
    return empty;
  }
}

export function sanitizeAuthVerificationDetail(rawMsg: string | null | undefined): string {
  const cleaned = (rawMsg || '')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-jwt]')
    .replace(/\bsb_(secret|publishable)_[A-Za-z0-9_-]+\b/g, '[redacted-key]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
}

export function classifySupabaseGetUserError(
  error: { message?: string | null; status?: number | null; code?: string | null } | null | undefined
): {
  kind: 'invalid_server_key' | 'session_not_found' | 'token_expired' | 'allow_jwks_fallback';
  status: 401 | 503;
  code: 'invalid_server_key' | 'session_not_found' | 'token_expired' | 'invalid_token';
  error: string;
} {
  const rawMsg = (error?.message || '').trim();
  const lowerMsg = rawMsg.toLowerCase();
  const rawCode = (error?.code || '').trim().toLowerCase();

  if (
    lowerMsg.includes('invalid api key') ||
    lowerMsg.includes('no api key') ||
    lowerMsg.includes('apikey')
  ) {
    return {
      kind: 'invalid_server_key',
      status: 503,
      code: 'invalid_server_key',
      error:
        'Server Supabase credentials are invalid or misconfigured. Verify SUPABASE_SERVICE_ROLE_KEY on the server.',
    };
  }

  if (
    rawCode === 'session_not_found' ||
    lowerMsg.includes('session_not_found') ||
    lowerMsg.includes('session from session_id claim') ||
    lowerMsg.includes('auth session missing')
  ) {
    return {
      kind: 'session_not_found',
      status: 401,
      code: 'session_not_found',
      error:
        'Your Supabase login session is no longer active on the server. Please sign out and sign in again.',
    };
  }

  if (lowerMsg.includes('expired')) {
    return {
      kind: 'token_expired',
      status: 401,
      code: 'token_expired',
      error: 'Unauthorized: Expired Supabase access token.',
    };
  }

  return {
    kind: 'allow_jwks_fallback',
    status: 401,
    code: 'invalid_token',
    error: rawMsg
      ? `Unauthorized: ${sanitizeAuthVerificationDetail(rawMsg)}`
      : 'Unauthorized: Invalid or expired Supabase access token.',
  };
}

