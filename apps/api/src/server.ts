import { createClient } from '@supabase/supabase-js';
import { buildApp } from './app';
import { loadEnv } from './env';
import { supabaseVerifier } from './lib/auth';
import { supabaseAdminRepo } from './modules/admin/repo';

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
  repo: admin
    ? supabaseAdminRepo(admin)
    : new Proxy({} as ReturnType<typeof supabaseAdminRepo>, {
        get: () => () => Promise.reject(new Error('database not configured')),
      }),
  checkDatabase: async () => {
    if (!admin) return false;
    const { error } = await admin.from('app_settings').select('key').limit(1);
    return !error;
  },
});

await app.listen({ port: env.PORT, host: env.HOST });
