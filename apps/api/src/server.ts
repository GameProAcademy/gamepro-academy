import { createClient } from '@supabase/supabase-js';
import { buildApp } from './app';
import { loadEnv } from './env';
import { supabaseVerifier } from './lib/auth';

const env = loadEnv();

const admin =
  env.SUPABASE_URL && env.SUPABASE_SECRET_KEY
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
    : null;

const app = await buildApp({
  env,
  verifyToken: env.SUPABASE_URL
    ? supabaseVerifier(env.SUPABASE_URL)
    : () => Promise.reject(new Error('auth not configured')),
  isStaff: async (userId) => {
    if (!admin) return false;
    const { data, error } = await admin.rpc('user_has_any_role', {
      p_user_id: userId,
      p_roles: ['admin', 'instructor', 'editor'],
    });
    return !error && data === true;
  },
  checkDatabase: async () => {
    if (!admin) return false;
    const { error } = await admin.from('app_settings').select('key').limit(1);
    return !error;
  },
});

await app.listen({ port: env.PORT, host: env.HOST });
