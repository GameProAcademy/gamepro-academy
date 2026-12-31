import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * supabase-js has no request timeout: a stalled connection leaves the screen loading forever.
 * Every request is aborted after 20 s so React Query can show the error state and retry.
 */
const REQUEST_TIMEOUT_MS = 20_000;
export const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal =
    init?.signal && 'any' in AbortSignal
      ? AbortSignal.any([init.signal, timeout])
      : (init?.signal ?? timeout);
  return fetch(input, { ...init, signal });
};

export const supabase: SupabaseClient | null =
  env.supabaseUrl && env.supabaseKey
    ? createClient(env.supabaseUrl, env.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          // PKCE: the sign-in comes back with a one-time code, never with the session tokens in the URL.
          flowType: 'pkce',
        },
        global: { fetch: fetchWithTimeout },
      })
    : null;

export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured (VITE_SUPABASE_URL/KEY).');
  return supabase;
}
