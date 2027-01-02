import type { SupabaseClient } from '@supabase/supabase-js';
import type { Locale, PageDocument, QuizInput } from '@gamepro/shared';

export interface TranslationRow {
  locale: Locale;
  status: string;
  title: string;
  [key: string]: unknown;
}

export interface CourseUsage {
  slug: string;
  modules: number;
  lessons: number;
  students: number;
  certificates: number;
}

export interface AdminRepo {
  hasPermission(userId: string, permission: string): Promise<boolean>;
  permissionsOf(userId: string): Promise<string[]>;
  audit(
    actorId: string,
    action: string,
    entity: string,
    entityId: string,
    details?: object,
  ): Promise<void>;
  stats(): Promise<Record<string, number>>;
  listCourses(): Promise<unknown[]>;
  getCourseTree(id: string): Promise<unknown | null>;
  /** What goes away with the course: shown before deleting, and checked again when deleting. */
  courseUsage(id: string): Promise<CourseUsage | null>;
  insert(table: string, row: Record<string, unknown>): Promise<{ id: string }>;
  update(table: string, id: string, patch: Record<string, unknown>): Promise<boolean>;
  remove(table: string, id: string): Promise<boolean>;
  upsertTranslations(table: string, fk: string, id: string, rows: TranslationRow[]): Promise<void>;
  translationsOf(table: string, fk: string, id: string): Promise<TranslationRow[]>;
  nextPosition(table: 'modules' | 'lessons', parentFk: string, parentId: string): Promise<number>;
  reorder(kind: 'modules' | 'lessons', parentId: string, ids: string[]): Promise<void>;
  parentOf(table: 'modules' | 'lessons', id: string): Promise<string | null>;
  getQuiz(lessonId: string): Promise<QuizInput | null>;
  saveQuiz(lessonId: string, doc: QuizInput): Promise<void>;
  /** Every quiz with its course/module/lesson titles and per-locale question coverage. */
  listQuizzes(): Promise<QuizSummary[]>;
  countLessons(moduleId: string): Promise<number>;
  listPages(): Promise<unknown[]>;
  createPage(slug: string, createdBy: string): Promise<{ id: string }>;
  getPage(id: string): Promise<unknown | null>;
  savePage(
    id: string,
    input: { locale: Locale; title: string; document: PageDocument; publish: boolean },
    actor: string,
  ): Promise<{ version_id: string } | null>;
  setPageStatus(id: string, status: 'draft' | 'published' | 'archived'): Promise<boolean>;
  removePage(id: string): Promise<boolean>;
  listTracks(): Promise<TrackRow[]>;
  createTrack(row: { slug: string; names: Record<string, string> }): Promise<{ id: string }>;
  updateTrack(
    id: string,
    patch: { slug?: string; names?: Record<string, string> },
  ): Promise<boolean>;
  removeTrack(id: string): Promise<boolean>;
  reorderTracks(ids: string[]): Promise<void>;
  /** Replaces the courses of a track. */
  setTrackCourses(trackId: string, courseIds: string[]): Promise<void>;
  /** Replaces the tracks of a course. */
  setCourseTracks(courseId: string, trackIds: string[]): Promise<void>;
}

export interface TrackRow {
  id: string;
  slug: string;
  position: number;
  names: Record<string, string>;
  course_ids: string[];
}

export interface QuizSummary {
  lesson_id: string;
  pass_percent: number;
  max_attempts: number | null;
  updated_at: string;
  questions: number;
  /** Number of questions that have a prompt in each locale. */
  coverage: Partial<Record<Locale, number>>;
  lesson: { status: string; titles: Partial<Record<Locale, string>> };
  module: { id: string; status: string; titles: Partial<Record<Locale, string>> };
  course: { id: string; slug: string; status: string; titles: Partial<Record<Locale, string>> };
}

interface QuizListRow {
  lesson_id: string;
  pass_percent: number;
  max_attempts: number | null;
  updated_at: string;
  quiz_questions: { id: string; quiz_question_translations: { locale: Locale }[] }[];
  lessons: {
    id: string;
    status: string;
    lesson_translations: { locale: Locale; title: string }[];
    modules: {
      id: string;
      status: string;
      module_translations: { locale: Locale; title: string }[];
      courses: {
        id: string;
        slug: string;
        status: string;
        course_translations: { locale: Locale; title: string }[];
      };
    };
  };
}

const titles = (rows: { locale: Locale; title: string }[]) =>
  Object.fromEntries(rows.map((r) => [r.locale, r.title])) as Partial<Record<Locale, string>>;

export function quizListRowToSummary(row: QuizListRow): QuizSummary {
  const coverage: Partial<Record<Locale, number>> = {};
  for (const q of row.quiz_questions) {
    for (const t of q.quiz_question_translations)
      coverage[t.locale] = (coverage[t.locale] ?? 0) + 1;
  }
  const l = row.lessons;
  const m = l.modules;
  const c = m.courses;
  return {
    lesson_id: row.lesson_id,
    pass_percent: row.pass_percent,
    max_attempts: row.max_attempts,
    updated_at: row.updated_at,
    questions: row.quiz_questions.length,
    coverage,
    lesson: { status: l.status, titles: titles(l.lesson_translations) },
    module: { id: m.id, status: m.status, titles: titles(m.module_translations) },
    course: { id: c.id, slug: c.slug, status: c.status, titles: titles(c.course_translations) },
  };
}

interface QuizRow {
  pass_percent: number;
  max_attempts: number | null;
  quiz_questions: {
    position: number;
    kind: 'single' | 'multiple';
    quiz_question_translations: { locale: Locale; prompt: string; explanation: string | null }[];
    quiz_options: {
      position: number;
      is_correct: boolean;
      quiz_option_translations: { locale: Locale; label: string }[];
    }[];
  }[];
}

/** DB rows → editor document (positions ordered, translations keyed by locale). */
export function quizRowToInput(row: QuizRow): QuizInput {
  return {
    pass_percent: row.pass_percent,
    max_attempts: row.max_attempts,
    questions: [...row.quiz_questions]
      .sort((a, b) => a.position - b.position)
      .map((q) => ({
        kind: q.kind,
        translations: Object.fromEntries(
          q.quiz_question_translations.map((t) => [
            t.locale,
            { prompt: t.prompt, explanation: t.explanation },
          ]),
        ),
        options: [...q.quiz_options]
          .sort((a, b) => a.position - b.position)
          .map((o) => ({
            is_correct: o.is_correct,
            translations: Object.fromEntries(
              o.quiz_option_translations.map((t) => [t.locale, { label: t.label }]),
            ),
          })),
      })),
  };
}

const ALLOWED_TABLES = new Set([
  'courses',
  'modules',
  'lessons',
  'course_translations',
  'module_translations',
  'lesson_translations',
]);

function assertTable(table: string): void {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`table not allowed: ${table}`);
}

export function supabaseAdminRepo(db: SupabaseClient): AdminRepo {
  return {
    async hasPermission(userId, permission) {
      const { data, error } = await db.rpc('user_has_permission', {
        p_user_id: userId,
        p_permission: permission,
      });
      if (error) throw error;
      return data === true;
    },
    async permissionsOf(userId) {
      const { data, error } = await db
        .from('user_roles')
        .select('role_key, roles!inner(role_permissions(permission_key))')
        .eq('user_id', userId);
      if (error) throw error;
      const out = new Set<string>();
      for (const row of (data ?? []) as unknown as {
        roles: { role_permissions: { permission_key: string }[] };
      }[]) {
        for (const rp of row.roles.role_permissions) out.add(rp.permission_key);
      }
      return [...out].sort();
    },
    async audit(actorId, action, entity, entityId, details = {}) {
      await db
        .from('audit_logs')
        .insert({ actor_id: actorId, action, entity, entity_id: entityId, details });
    },
    async stats() {
      const count = async (table: string, filter?: [string, string]) => {
        let q = db.from(table).select('*', { count: 'exact', head: true });
        if (filter) q = q.eq(filter[0], filter[1]);
        const { count: c, error } = await q;
        if (error) throw error;
        return c ?? 0;
      };
      const [students, courses, published, drafts, lessons, enrollments, completedLessons] =
        await Promise.all([
          count('profiles'),
          count('courses'),
          count('courses', ['status', 'published']),
          count('courses', ['status', 'draft']),
          count('lessons'),
          count('enrollments'),
          db
            .from('lesson_progress')
            .select('*', { count: 'exact', head: true })
            .not('completed_at', 'is', null)
            .then((r) => r.count ?? 0),
        ]);
      return { students, courses, published, drafts, lessons, enrollments, completedLessons };
    },
    async listCourses() {
      const { data, error } = await db
        .from('courses')
        .select(
          'id, slug, status, level, featured, position, updated_at, course_translations(locale, status, title), modules(count)',
        )
        .order('position')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    async courseUsage(id) {
      const { data: course, error } = await db
        .from('courses')
        .select('slug')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!course) return null;
      const count = async (table: string, column: string, select = '*') => {
        const { count: n, error: e } = await db
          .from(table)
          .select(select, { count: 'exact', head: true })
          .eq(column, id);
        if (e) throw e;
        return n ?? 0;
      };
      const [modules, lessons, students, certificates] = await Promise.all([
        count('modules', 'course_id'),
        count('lessons', 'modules.course_id', 'id, modules!inner(course_id)'),
        count('enrollments', 'course_id'),
        count('certificates', 'course_id'),
      ]);
      return { slug: course.slug as string, modules, lessons, students, certificates };
    },
    async getCourseTree(id) {
      const { data, error } = await db
        .from('courses')
        .select(
          `id, slug, status, level, featured, certificate_enabled, cover_path, position,
           course_translations(*),
           modules(id, position, status, release_after_days, module_translations(*),
             lessons(id, position, status, required, duration_seconds, allow_pdf_download, lesson_translations(*)))`,
        )
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async insert(table, row) {
      assertTable(table);
      const { data, error } = await db.from(table).insert(row).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },
    async update(table, id, patch) {
      assertTable(table);
      if (Object.keys(patch).length === 0) return true;
      const { data, error } = await db.from(table).update(patch).eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async remove(table, id) {
      assertTable(table);
      const { data, error } = await db.from(table).delete().eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async upsertTranslations(table, fk, id, rows) {
      assertTable(table);
      if (rows.length === 0) return;
      const { error } = await db.from(table).upsert(
        rows.map((r) => ({ ...r, [fk]: id, updated_at: new Date().toISOString() })),
        {
          onConflict: `${fk},locale`,
        },
      );
      if (error) throw error;
    },
    async translationsOf(table, fk, id) {
      assertTable(table);
      const { data, error } = await db.from(table).select('*').eq(fk, id);
      if (error) throw error;
      return (data ?? []) as TranslationRow[];
    },
    async nextPosition(table, parentFk, parentId) {
      const { data, error } = await db
        .from(table)
        .select('position')
        .eq(parentFk, parentId)
        .order('position', { ascending: false })
        .limit(1);
      if (error) throw error;
      return ((data?.[0] as { position: number } | undefined)?.position ?? 0) + 1;
    },
    async reorder(kind, parentId, ids) {
      const fn = kind === 'modules' ? 'reorder_modules' : 'reorder_lessons';
      const arg = kind === 'modules' ? { p_course_id: parentId } : { p_module_id: parentId };
      const { error } = await db.rpc(fn, { ...arg, p_ids: ids });
      if (error) throw error;
    },
    async getQuiz(lessonId) {
      const { data, error } = await db
        .from('quizzes')
        .select(
          'pass_percent, max_attempts, quiz_questions(position, kind, quiz_question_translations(locale, prompt, explanation), quiz_options(position, is_correct, quiz_option_translations(locale, label)))',
        )
        .eq('lesson_id', lessonId)
        .maybeSingle();
      if (error) throw error;
      return data ? quizRowToInput(data as unknown as QuizRow) : null;
    },
    async saveQuiz(lessonId, doc) {
      const { error } = await db.rpc('admin_save_quiz', { p_lesson_id: lessonId, p_doc: doc });
      if (error) throw error;
    },
    async listQuizzes() {
      const { data, error } = await db
        .from('quizzes')
        .select(
          `lesson_id, pass_percent, max_attempts, updated_at,
           quiz_questions(id, quiz_question_translations(locale)),
           lessons!inner(id, status, lesson_translations(locale, title),
             modules!inner(id, status, module_translations(locale, title),
               courses!inner(id, slug, status, course_translations(locale, title))))`,
        )
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as unknown as QuizListRow[]).map(quizListRowToSummary);
    },
    async countLessons(moduleId) {
      const { count, error } = await db
        .from('lessons')
        .select('id', { count: 'exact', head: true })
        .eq('module_id', moduleId);
      if (error) throw error;
      return count ?? 0;
    },
    async listPages() {
      const { data, error } = await db
        .from('pages')
        .select('id, slug, status, updated_at, page_translations(locale, status, title)')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    async createPage(slug, createdBy) {
      const { data, error } = await db
        .from('pages')
        .insert({ slug, created_by: createdBy })
        .select('id')
        .single();
      if (error) throw error;
      return data as { id: string };
    },
    async getPage(id) {
      const { data, error } = await db
        .from('pages')
        .select(
          'id, slug, status, updated_at, page_translations(locale, status, title, published_version_id)',
        )
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      // Latest saved version per locale (draft or published) for the editor.
      const { data: versions, error: vErr } = await db
        .from('page_versions')
        .select('id, locale, document, created_at')
        .eq('page_id', id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (vErr) throw vErr;
      const latest: Record<string, unknown> = {};
      for (const v of versions ?? []) {
        const loc = (v as { locale: string }).locale;
        if (!latest[loc]) latest[loc] = v;
      }
      return { ...data, latest };
    },
    async savePage(id, input, actor) {
      const { data: page, error: pErr } = await db
        .from('pages')
        .select('id')
        .eq('id', id)
        .maybeSingle();
      if (pErr) throw pErr;
      if (!page) return null;
      const { data: version, error } = await db
        .from('page_versions')
        .insert({ page_id: id, locale: input.locale, document: input.document, created_by: actor })
        .select('id')
        .single();
      if (error) throw error;
      const vid = (version as { id: string }).id;
      const { data: current } = await db
        .from('page_translations')
        .select('status, published_version_id')
        .eq('page_id', id)
        .eq('locale', input.locale)
        .maybeSingle();
      const cur = current as { status: string; published_version_id: string | null } | null;
      const { error: tErr } = await db.from('page_translations').upsert(
        {
          page_id: id,
          locale: input.locale,
          title: input.title,
          status: input.publish ? 'published' : (cur?.status ?? 'draft'),
          published_version_id: input.publish ? vid : (cur?.published_version_id ?? null),
        },
        { onConflict: 'page_id,locale' },
      );
      if (tErr) throw tErr;
      await db.from('pages').update({ updated_at: new Date().toISOString() }).eq('id', id);
      return { version_id: vid };
    },
    async setPageStatus(id, status) {
      const { data, error } = await db.from('pages').update({ status }).eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async removePage(id) {
      const { data, error } = await db.from('pages').delete().eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async listTracks() {
      const { data, error } = await db
        .from('categories')
        .select('id, slug, position, names, course_categories(course_id)')
        .order('position')
        .order('created_at');
      if (error) throw error;
      return (
        (data ?? []) as unknown as (Omit<TrackRow, 'course_ids'> & {
          course_categories: { course_id: string }[];
        })[]
      ).map(({ course_categories, ...t }) => ({
        ...t,
        course_ids: course_categories.map((c) => c.course_id),
      }));
    },
    async createTrack(row) {
      const { data: last } = await db
        .from('categories')
        .select('position')
        .order('position', { ascending: false })
        .limit(1)
        .maybeSingle();
      const position = ((last as { position: number } | null)?.position ?? 0) + 1;
      const { data, error } = await db
        .from('categories')
        .insert({ ...row, position })
        .select('id')
        .single();
      if (error) throw error;
      return { id: (data as { id: string }).id };
    },
    async updateTrack(id, patch) {
      const { data, error } = await db.from('categories').update(patch).eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async removeTrack(id) {
      const { data, error } = await db.from('categories').delete().eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async reorderTracks(ids) {
      for (const [i, id] of ids.entries()) {
        const { error } = await db
          .from('categories')
          .update({ position: i + 1 })
          .eq('id', id);
        if (error) throw error;
      }
    },
    async setTrackCourses(trackId, courseIds) {
      const { error: del } = await db.from('course_categories').delete().eq('category_id', trackId);
      if (del) throw del;
      if (courseIds.length === 0) return;
      const { error } = await db
        .from('course_categories')
        .insert(courseIds.map((course_id) => ({ course_id, category_id: trackId })));
      if (error) throw error;
    },
    async setCourseTracks(courseId, trackIds) {
      const { error: del } = await db.from('course_categories').delete().eq('course_id', courseId);
      if (del) throw del;
      if (trackIds.length === 0) return;
      const { error } = await db
        .from('course_categories')
        .insert(trackIds.map((category_id) => ({ course_id: courseId, category_id })));
      if (error) throw error;
    },
    async parentOf(table, id) {
      const col = table === 'modules' ? 'course_id' : 'module_id';
      const { data, error } = await db.from(table).select(col).eq('id', id).maybeSingle();
      if (error) throw error;
      return ((data as Record<string, string> | null)?.[col] as string | undefined) ?? null;
    },
  };
}
