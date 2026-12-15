import { createClient } from '@supabase/supabase-js';
import { buildApp } from './app';
import { loadEnv } from './env';
import { supabaseVerifier } from './lib/auth';
import { supabaseAdminRepo } from './modules/admin/repo';
import { r2Storage } from './modules/files/storage';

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
  storage:
    env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
      ? r2Storage({
          accountId: env.R2_ACCOUNT_ID,
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
          bucket: env.R2_BUCKET,
        })
      : null,
  files: {
    canManage: async (userId) => {
      if (!admin) return false;
      const { data } = await admin.rpc('user_has_permission', {
        p_user_id: userId,
        p_permission: 'courses.manage',
      });
      return data === true;
    },
    canOperate: async (userId) => {
      if (!admin) return false;
      const { data } = await admin.rpc('user_has_permission', {
        p_user_id: userId,
        p_permission: 'settings.manage',
      });
      return data === true;
    },
    isReferenced: async (key) => {
      if (!admin) return true;
      const [c, l] = await Promise.all([
        admin.from('courses').select('id', { count: 'exact', head: true }).eq('cover_path', key),
        admin
          .from('lesson_translations')
          .select('lesson_id', { count: 'exact', head: true })
          .eq('pdf_path', key),
      ]);
      if (c.error || l.error) return true; // fail closed
      return (c.count ?? 0) + (l.count ?? 0) > 0;
    },
    wpCoverJobs: async () => {
      if (!admin) return [];
      const { data, error } = await admin
        .from('courses')
        .select('id, source_cover_url')
        .eq('source_system', 'wp-tutor')
        .is('cover_path', null)
        .not('source_cover_url', 'is', null);
      if (error) throw error;
      return (data ?? []).map((r) => ({
        id: (r as { id: string }).id,
        url: (r as { source_cover_url: string }).source_cover_url,
      }));
    },
    setCoverPath: async (courseId, key) => {
      if (!admin) return;
      const { error } = await admin.from('courses').update({ cover_path: key }).eq('id', courseId);
      if (error) throw error;
    },
    lessonPdfFor: async (userId, lessonId, locale) => {
      if (!admin) return null;
      const { data: tr } = await admin
        .from('lesson_translations')
        .select('pdf_path, lessons!inner(status, modules!inner(course_id))')
        .eq('lesson_id', lessonId)
        .eq('locale', locale)
        .eq('status', 'published')
        .maybeSingle();
      const row = tr as unknown as {
        pdf_path: string | null;
        lessons: { status: string; modules: { course_id: string } };
      } | null;
      if (!row?.pdf_path || row.lessons.status !== 'published') return null;
      const { data: enr } = await admin
        .from('enrollments')
        .select('status')
        .eq('user_id', userId)
        .eq('course_id', row.lessons.modules.course_id)
        .in('status', ['active', 'completed'])
        .maybeSingle();
      return enr ? row.pdf_path : null;
    },
  },
  checkDatabase: async () => {
    if (!admin) return false;
    const { error } = await admin.from('app_settings').select('key').limit(1);
    return !error;
  },
});

await app.listen({ port: env.PORT, host: env.HOST });
