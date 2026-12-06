export interface AuthValidationResult {
  valid: boolean;
  error?: string;
  normalizedEmail: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PROTECTED_TABS = new Set([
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
]);

export function normalizeAuthEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

export function validateEmailFormat(email: string): AuthValidationResult {
  const normalizedEmail = normalizeAuthEmail(email);
  if (!normalizedEmail) {
    return { valid: false, error: 'Email address is required.', normalizedEmail };
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return {
      valid: false,
      error: 'Please enter a valid email address (e.g. name@company.com).',
      normalizedEmail,
    };
  }
  return { valid: true, normalizedEmail };
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (!password) {
    return { valid: false, error: 'Password is required.' };
  }
  if (password.length < 6) {
    return {
      valid: false,
      error: 'Password must be at least 6 characters long.',
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      error: 'Password must be 128 characters or fewer.',
    };
  }
  return { valid: true };
}

export function validateSignInInput(input: {
  email: string;
  password: string;
}): AuthValidationResult {
  const emailCheck = validateEmailFormat(input.email);
  if (!emailCheck.valid) return emailCheck;

  if (!input.password) {
    return {
      valid: false,
      error: 'Password is required.',
      normalizedEmail: emailCheck.normalizedEmail,
    };
  }

  return { valid: true, normalizedEmail: emailCheck.normalizedEmail };
}

export function validateSignUpInput(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword?: string;
}): AuthValidationResult {
  const cleanName = (input.fullName || '').trim();
  if (cleanName.length < 2) {
    return {
      valid: false,
      error: 'Please enter your full name or business name (at least 2 characters).',
      normalizedEmail: normalizeAuthEmail(input.email),
    };
  }

  const emailCheck = validateEmailFormat(input.email);
  if (!emailCheck.valid) return emailCheck;

  const pwCheck = validatePasswordStrength(input.password);
  if (!pwCheck.valid) {
    return {
      valid: false,
      error: pwCheck.error,
      normalizedEmail: emailCheck.normalizedEmail,
    };
  }

  if (input.confirmPassword !== undefined && input.password !== input.confirmPassword) {
    return {
      valid: false,
      error: 'Passwords do not match. Please re-enter your password.',
      normalizedEmail: emailCheck.normalizedEmail,
    };
  }

  return { valid: true, normalizedEmail: emailCheck.normalizedEmail };
}

export function isDuplicateSignUpResponse(data: {
  user?: { identities?: unknown[] | null } | null;
} | null | undefined): boolean {
  const identities = data?.user?.identities;
  return Boolean(data?.user && Array.isArray(identities) && identities.length === 0);
}

export function normalizeSupabaseAuthError(
  rawMessage: string | undefined | null,
  mode: 'signin' | 'signup' | 'reset'
): string {
  const msg = (rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_grant') ||
    lower.includes('invalid credentials')
  ) {
    return 'Invalid email or password. Please try again.';
  }

  if (lower.includes('email not confirmed') || lower.includes('email_not_confirmed')) {
    return 'Email not confirmed. Please open the verification link sent to your inbox before signing in.';
  }

  if (
    lower.includes('user already registered') ||
    lower.includes('already registered') ||
    lower.includes('already_exists') ||
    lower.includes('email address already')
  ) {
    return 'An account with this email already exists. Please sign in instead.';
  }

  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Password does not meet security requirements (minimum 6 characters).';
  }

  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('email rate limit')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  if (mode === 'signin' && !msg) {
    return 'Invalid email or password. Please try again.';
  }

  return msg || 'Authentication failed. Please try again.';
}

export function resolveProtectedRouteState(options: {
  pathname: string;
  isAuthenticated: boolean;
  activeTab?: string;
}): {
  redirectPath: string | null;
  resolvedTab: string;
  accessDeniedRedirect: boolean;
} {
  const cleanPath = (options.pathname || '/').replace(/\/+$/, '') || '/';
  const segment = cleanPath.replace(/^\/+/, '');

  if (!options.isAuthenticated) {
    const triedProtected = cleanPath !== '/login' && (cleanPath === '/' || PROTECTED_TABS.has(segment) || segment.length > 0);
    return {
      redirectPath: cleanPath === '/login' ? null : '/login',
      resolvedTab: 'dashboard',
      accessDeniedRedirect: triedProtected && cleanPath !== '/',
    };
  }

  if (cleanPath === '/' || cleanPath === '/login') {
    const nextTab = options.activeTab && PROTECTED_TABS.has(options.activeTab) ? options.activeTab : 'dashboard';
    return {
      redirectPath: `/${nextTab}`,
      resolvedTab: nextTab,
      accessDeniedRedirect: false,
    };
  }

  if (PROTECTED_TABS.has(segment)) {
    return {
      redirectPath: null,
      resolvedTab: segment,
      accessDeniedRedirect: false,
    };
  }

  return {
    redirectPath: '/dashboard',
    resolvedTab: 'dashboard',
    accessDeniedRedirect: false,
  };
}
