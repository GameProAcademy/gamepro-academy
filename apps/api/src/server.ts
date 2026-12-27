import { createClient } from '@supabase/supabase-js';
import { buildApp } from './app';
import { loadEnv } from './env';
import { supabaseVerifier } from './lib/auth';
import { supabaseAdminRepo } from './modules/admin/repo';
import { supabaseStudentsRepo } from './modules/students/repo';
import { r2Storage } from './modules/files/storage';

const env = loadEnv();

const admin =
  env.SUPABASE_URL && env.SUPABASE_SECRET_KEY
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
    : null;

/** Course of a published lesson in a published module, if the user may access it (paywall + enrollment). */
async function enrolledCourseOfLesson(
  db: NonNullable<typeof admin>,
  userId: string,
  lessonId: string,
): Promise<string | null> {
  const { data: l } = await db
    .from('lessons')
    .select('status, modules!inner(status, course_id, courses!inner(status))')
    .eq('id', lessonId)
    .maybeSingle();
  const row = l as unknown as {
    status: string;
    modules: { status: string; course_id: string; courses: { status: string } };
  } | null;
  if (
    !row ||
    row.status !== 'published' ||
    row.modules.status !== 'published' ||
    row.modules.courses.status !== 'published'
  )
    return null;
  // One access rule for the whole Academy (GamePro paywall, see migration 20261221100000): the pass in
  // 'gamepro' mode, the allowlist in 'private', everyone in 'open'; staff always.
  const { data: ok, error: accessError } = await db.rpc('academy_access_ok_for', { p_uid: userId });
  if (accessError || ok !== true) return null;
  // Scheduled release (drip): nothing of a module is served before its unlock moment.
  const { data: released, error: releaseError } = await db.rpc('lesson_released_for', {
    p_uid: userId,
    p_lesson_id: lessonId,
  });
  if (releaseError || released !== true) return null;
  const { data: mode } = await db.rpc('academy_mode');
  if (mode === 'gamepro') return row.modules.course_id;
  const { data: enr } = await db
    .from('enrollments')
    .select('status')
    .eq('user_id', userId)
    .eq('course_id', row.modules.course_id)
    .in('status', ['active', 'completed'])
    .maybeSingle();
  return enr ? row.modules.course_id : null;
}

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
  students: admin ? supabaseStudentsRepo(admin) : undefined,
  backchannel: admin
    ? {
        revoke: async (subject: string) => {
          const { data, error } = await admin.rpc('gamepro_revoke_sessions_by_subject', {
            _subject: subject,
          });
          if (error) throw new Error('revoke failed');
          return Number(data ?? 0);
        },
        applyEvent: async (event) => {
          if (event.type === 'commercial.mode') {
            const { data, error } = await admin.rpc('gamepro_commercial_mode_event', {
              _data: event.data,
            });
            if (error) throw new Error('event failed');
            return data as { result: string };
          }
          if (event.type === 'entitlements.update') {
            const { data, error } = await admin.rpc('gamepro_entitlements_event', {
              _subject: event.sub,
              _data: event.data,
            });
            if (error) throw new Error('event failed');
            return data as { result: string };
          }
          const { data, error } = await admin.rpc('gamepro_account_event', {
            _type: event.type,
            _subject: event.sub,
            _data: event.data,
          });
          if (error) throw new Error('event failed');
          return data as { result: string };
        },
      }
    : null,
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
      const [c, t, l, a] = await Promise.all([
        admin.from('courses').select('id', { count: 'exact', head: true }).eq('cover_path', key),
        admin
          .from('course_translations')
          .select('course_id', { count: 'exact', head: true })
          .eq('cover_path', key),
        admin
          .from('lesson_translations')
          .select('lesson_id', { count: 'exact', head: true })
          .eq('pdf_path', key),
        admin
          .from('lesson_attachments')
          .select('id', { count: 'exact', head: true })
          .eq('file_path', key),
      ]);
      if (c.error || t.error || l.error || a.error) return true; // fail closed
      if ((c.count ?? 0) + (t.count ?? 0) + (l.count ?? 0) + (a.count ?? 0) > 0) return true;
      if (!key.startsWith('media/')) return false;
      const m = await admin
        .from('lesson_translations')
        .select('lesson_id', { count: 'exact', head: true })
        .like('content::text', `%${key}%`);
      return m.error ? true : (m.count ?? 0) > 0;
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
      const localized = await admin
        .from('course_translations')
        .select('course_id, locale, source_cover_url')
        .is('cover_path', null)
        .not('source_cover_url', 'is', null);
      if (localized.error) throw localized.error;
      return [
        ...(data ?? []).map((r) => ({
          id: (r as { id: string }).id,
          url: (r as { source_cover_url: string }).source_cover_url,
        })),
        ...(
          (localized.data ?? []) as {
            course_id: string;
            locale: string;
            source_cover_url: string;
          }[]
        ).map((r) => ({ id: r.course_id, locale: r.locale, url: r.source_cover_url })),
      ];
    },
    setCoverPath: async (courseId, key, locale) => {
      if (!admin) return;
      const { error } = locale
        ? await admin
            .from('course_translations')
            .update({ cover_path: key })
            .eq('course_id', courseId)
            .eq('locale', locale)
        : await admin.from('courses').update({ cover_path: key }).eq('id', courseId);
      if (error) throw error;
    },
    lessonAttachmentsFor: async (userId, lessonId, locale) => {
      if (!admin) return null;
      const course = await enrolledCourseOfLesson(admin, userId, lessonId);
      if (!course) return null;
      const { data, error } = await admin
        .from('lesson_attachments')
        .select('id, file_name, mime_type, size_bytes, locale')
        .eq('lesson_id', lessonId)
        .or(`locale.is.null,locale.eq.${locale}`)
        .order('created_at');
      if (error) throw error;
      return (data ?? []).map(({ id, file_name, mime_type, size_bytes }) => ({
        id,
        file_name,
        mime_type,
        size_bytes: Number(size_bytes),
      }));
    },
    attachmentFor: async (userId, attachmentId) => {
      if (!admin) return null;
      const { data } = await admin
        .from('lesson_attachments')
        .select('id, lesson_id, file_path, file_name, mime_type, size_bytes')
        .eq('id', attachmentId)
        .maybeSingle();
      if (!data) return null;
      const course = await enrolledCourseOfLesson(admin, userId, data.lesson_id as string);
      if (!course) return null;
      return {
        id: data.id as string,
        file_path: data.file_path as string,
        file_name: data.file_name as string,
        mime_type: data.mime_type as string,
        size_bytes: Number(data.size_bytes),
      };
    },
    adminListAttachments: async (lessonId) => {
      if (!admin) return [];
      const { data, error } = await admin
        .from('lesson_attachments')
        .select('id, file_name, mime_type, size_bytes, locale')
        .eq('lesson_id', lessonId)
        .order('created_at');
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, size_bytes: Number(r.size_bytes) })) as never;
    },
    adminAddAttachment: async (row) => {
      if (!admin) throw new Error('database_not_configured');
      const { data, error } = await admin
        .from('lesson_attachments')
        .insert(row)
        .select('id, file_name, mime_type, size_bytes')
        .single();
      if (error) throw error;
      return { ...data, size_bytes: Number(data.size_bytes) } as never;
    },
    adminRemoveAttachment: async (attachmentId) => {
      if (!admin) return null;
      const { data, error } = await admin
        .from('lesson_attachments')
        .delete()
        .eq('id', attachmentId)
        .select('file_path')
        .maybeSingle();
      if (error) throw error;
      return (data?.file_path as string | undefined) ?? null;
    },
    lessonContentFor: async (userId, lessonId, locale) => {
      if (!admin) return null;
      const { data, error } = await admin.rpc('lesson_content_for', {
        p_uid: userId,
        p_lesson_id: lessonId,
        p_locale: locale,
      });
      if (error) throw error;
      return data ?? null;
    },
    lessonContentStaff: async (lessonId, locale) => {
      if (!admin) return null;
      const { data, error } = await admin.rpc('lesson_content_staff', {
        p_lesson_id: lessonId,
        p_locale: locale,
      });
      if (error) throw error;
      return data ?? null;
    },
    importCourse: async (doc) => {
      if (!admin) throw new Error('database not configured');
      const { data, error } = await admin.rpc('import_course_doc', { p_doc: doc });
      if (error) throw error;
      return String(data);
    },
    ingestTokenValid: async (sha256) => {
      if (!admin || !/^[0-9a-f]{64}$/.test(sha256)) return false;
      const { data, error } = await admin
        .from('media_ingest_tokens')
        .select('token_sha256')
        .eq('token_sha256', sha256)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();
      return !error && Boolean(data);
    },
    lessonPdfFor: async (userId, lessonId, locale) => {
      if (!admin) return null;
      const { data: rel } = await admin.rpc('lesson_released_for', {
        p_uid: userId,
        p_lesson_id: lessonId,
      });
      if (rel !== true) return null;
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
      const { data: ok, error: accessError } = await admin.rpc('academy_access_ok_for', {
        p_uid: userId,
      });
      if (accessError || ok !== true) return null;
      const { data: mode } = await admin.rpc('academy_mode');
      if (mode === 'gamepro') return row.pdf_path;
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
