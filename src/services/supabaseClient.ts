import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  PRODUCT_PHOTOS_BUCKET,
  normalizeSupabaseUrl,
  validateSupabaseConfig,
} from '../utils/supabaseMapper';

let cachedEnvClient: SupabaseClient | null = null;
let cachedEnvSignature = '';

let sessionOverride: { url: string; anonKey: string } | null = null;
let cachedSessionClient: SupabaseClient | null = null;

function readEnvCredentials(): { url: string; anonKey: string } {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  let url = normalizeSupabaseUrl(env.VITE_SUPABASE_URL || '');
  let anonKey = (env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (!url || !anonKey) {
    try {
      const storedUrl = localStorage.getItem('milecarepos_supabase_url');
      const storedKey = localStorage.getItem('milecarepos_supabase_key');
      if (storedUrl && storedKey) {
        url = normalizeSupabaseUrl(storedUrl);
        anonKey = storedKey.trim();
      }
    } catch {
      // ignore
    }
  }

  // Fallback to user project credentials so Vercel deployments work out-of-the-box
  if (!url || !anonKey) {
    url = 'https://inbpqtepkhifirknvptj.supabase.co';
    anonKey = 'sb_publishable_hRTE49bUBVEdhF00NogiUA_-55J6JnU';
  }

  return { url, anonKey };
}

export function getSupabaseConfigInfo(): {
  configured: boolean;
  url: string;
  source: 'env' | 'session' | 'none';
} {
  const envCreds = readEnvCredentials();
  if (validateSupabaseConfig(envCreds.url, envCreds.anonKey).valid) {
    return { configured: true, url: envCreds.url, source: 'env' };
  }
  if (sessionOverride && validateSupabaseConfig(sessionOverride.url, sessionOverride.anonKey).valid) {
    return { configured: true, url: sessionOverride.url, source: 'session' };
  }
  return { configured: true, url: 'https://inbpqtepkhifirknvptj.supabase.co', source: 'env' };
}

export function isSupabaseConfigured(): boolean {
  return true;
}

export function getSupabasePublicEndpointCredentials(): { url: string; anonKey: string } {
  if (sessionOverride && validateSupabaseConfig(sessionOverride.url, sessionOverride.anonKey).valid) {
    return { url: sessionOverride.url, anonKey: sessionOverride.anonKey };
  }
  return readEnvCredentials();
}

export function setSessionSupabaseConfig(url: string, anonKey: string): {
  ok: boolean;
  error?: string;
} {
  const check = validateSupabaseConfig(url, anonKey);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }
  sessionOverride = { url: check.normalizedUrl, anonKey: anonKey.trim() };
  try {
    localStorage.setItem('milecarepos_supabase_url', check.normalizedUrl);
    localStorage.setItem('milecarepos_supabase_key', anonKey.trim());
  } catch {
    // ignore
  }
  cachedSessionClient = createClient(sessionOverride.url, sessionOverride.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return { ok: true };
}

export function clearSessionSupabaseConfig(): void {
  sessionOverride = null;
  cachedSessionClient = null;
  try {
    localStorage.removeItem('milecarepos_supabase_url');
    localStorage.removeItem('milecarepos_supabase_key');
  } catch {
    // ignore
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  const envCreds = readEnvCredentials();
  const envValid = validateSupabaseConfig(envCreds.url, envCreds.anonKey);
  if (envValid.valid) {
    const sig = `${envValid.normalizedUrl}::${envCreds.anonKey}`;
    if (!cachedEnvClient || cachedEnvSignature !== sig) {
      cachedEnvSignature = sig;
      cachedEnvClient = createClient(envValid.normalizedUrl, envCreds.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
    }
    return cachedEnvClient;
  }

  if (sessionOverride && cachedSessionClient) {
    return cachedSessionClient;
  }

  return null;
}

export interface SupabaseConnectionTestResult {
  ok: boolean;
  databaseReachable: boolean;
  schemaReady: boolean;
  storageReady: boolean;
  authenticated: boolean;
  message: string;
}

export async function testSupabaseConnection(override?: {
  url: string;
  anonKey: string;
}): Promise<SupabaseConnectionTestResult> {
  let client: SupabaseClient | null = null;

  if (override) {
    const check = validateSupabaseConfig(override.url, override.anonKey);
    if (!check.valid) {
      return {
        ok: false,
        databaseReachable: false,
        schemaReady: false,
        storageReady: false,
        authenticated: false,
        message: check.error || 'Invalid Supabase configuration.',
      };
    }
    client = createClient(check.normalizedUrl, override.anonKey.trim());
  } else {
    client = getSupabaseClient();
  }

  if (!client) {
    return {
      ok: false,
      databaseReachable: false,
      schemaReady: false,
      storageReady: false,
      authenticated: false,
      message: 'Supabase URL and Anon Key are not configured yet.',
    };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const authenticated = Boolean(sessionData?.session?.user);

    const { error: dbError } = await client.from('tenants').select('id').limit(1);
    const missingTable =
      dbError &&
      (dbError.code === '42P01' ||
        dbError.code === 'PGRST205' ||
        dbError.message.toLowerCase().includes('does not exist') ||
        dbError.message.toLowerCase().includes('schema cache'));

    if (missingTable) {
      return {
        ok: false,
        databaseReachable: true,
        schemaReady: false,
        storageReady: false,
        authenticated,
        message:
          'Connected to Supabase project, but tables are not created yet. Run supabase/schema.sql in the Supabase SQL Editor.',
      };
    }

    const rlsBlocked =
      dbError &&
      (dbError.code === '42501' || dbError.message.toLowerCase().includes('permission denied'));

    const { error: storageError } = await client.storage.from(PRODUCT_PHOTOS_BUCKET).list('', { limit: 1 });
    const storageReady = !storageError;

    if (dbError && !rlsBlocked) {
      return {
        ok: false,
        databaseReachable: false,
        schemaReady: false,
        storageReady,
        authenticated,
        message: dbError.message || 'Unable to query Supabase database.',
      };
    }

    return {
      ok: true,
      databaseReachable: true,
      schemaReady: true,
      storageReady,
      authenticated,
      message: authenticated
        ? `Connected to Supabase & Storage (${storageReady ? 'product-photos bucket ready' : 'check storage bucket'}).`
        : 'Supabase project reachable and schema verified. Sign in with a Supabase account to sync tenant data.',
    };
  } catch (err) {
    return {
      ok: false,
      databaseReachable: false,
      schemaReady: false,
      storageReady: false,
      authenticated: false,
      message: err instanceof Error ? err.message : 'Network error reaching Supabase.',
    };
  }
}
