import { afterEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.hoisted(() => vi.fn<(...args: unknown[]) => object>(() => ({})));
vi.mock('@supabase/supabase-js', () => ({ createClient }));
vi.mock('./env', () => ({ env: { supabaseUrl: 'https://x.supabase.co', supabaseKey: 'k' } }));

afterEach(() => vi.resetModules());

describe('Supabase client', () => {
  it('signs in with PKCE, so session tokens never travel in the URL', async () => {
    await import('./supabase');
    const options = createClient.mock.calls[0]?.[2] as { auth: Record<string, unknown> };
    expect(options.auth.flowType).toBe('pkce');
    expect(options.auth.detectSessionInUrl).toBe(true);
  });
});
