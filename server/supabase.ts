import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function getSupabaseEnv(): { url: string; serviceRoleKey: string } {
  return {
    url: (process.env.SUPABASE_URL || '').trim(),
    serviceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  };
}

export function isSupabaseConfigured(): boolean {
  const { url, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && serviceRoleKey && /^https?:\/\//i.test(url));
}

export class DatabaseNotConfiguredError extends Error {
  status = 503;
  code = 'DB_NOT_CONFIGURED';
  constructor() {
    super('Database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server secrets.');
    this.name = 'DatabaseNotConfiguredError';
  }
}

export function getSupabaseAdmin(): SupabaseClient {
  const { url, serviceRoleKey } = getSupabaseEnv();
  if (!url || !serviceRoleKey || !/^https?:\/\//i.test(url)) {
    throw new DatabaseNotConfiguredError();
  }
  const cacheSignature = `${url}::${serviceRoleKey.length}::${serviceRoleKey.slice(-6)}`;
  if (cachedClient && cachedKey === cacheSignature) {
    return cachedClient;
  }
  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedKey = cacheSignature;
  return cachedClient;
}
