import type { Locale } from '@gamepro/shared';
import { db } from './supabase';

export interface Translated {
  locale: Locale;
  title: string;
  description?: string | null;
  /** Optional per-language cover (falls back to the course cover). */
  cover_path?: string | null;
}

export interface CourseSummary {
  id: string;
  slug: string;
  level: 'beginner' | 'intermediate' | 'advanced' | null;
  featured: boolean;
  certificate_enabled?: boolean;
  cover_path: string | null;
  course_translations: Translated[];
  course_categories?: { category_id: string }[];
  modules: { id: string; lessons: { id: string; duration_seconds: number | null }[] }[];
}

/** Picks the translation for `locale`; never silently falls back (mission §7.1). */
/**
 * Translation for the visitor's language, falling back to pt-BR (the base language of the catalog
 * migrated from WordPress) and then to any available one. RLS only returns published rows.
 */
export function pick<T extends { locale: Locale }>(rows: T[], locale: string): T | undefined {
  return rows.find((r) => r.locale === locale) ?? rows.find((r) => r.locale === 'pt-BR') ?? rows[0];
}

/**
 * Cover for the visitor's language: the translation's own cover when it has one, else the course
 * cover. Uses the exact locale only (a pt-PT visitor never gets another language's title art by
 * fallback; they get the course cover).
 */
export function coverPathFor(
  course: { cover_path: string | null; course_translations?: Translated[] },
  locale: string,
): string | null {
  const own = course.course_translations?.find((t) => t.locale === locale)?.cover_path;
  return own || course.cover_path;
}

export async function fetchCatalog(): Promise<CourseSummary[]> {
  const { data, error } = await db()
    .from('courses')
    .select(
      'id, slug, level, featured, cover_path, position, course_translations(locale, title, description, cover_path), course_categories(category_id), modules(id, lessons(id, duration_seconds))',
    )
    .eq('status', 'published')
    .order('position');
  if (error) throw error;
  return (data ?? []) as unknown as CourseSummary[];
}

export interface LessonTranslation {
  locale: Locale;
  title: string;
  description: string | null;
  body_md: string | null;
  video_provider: 'dailymotion' | 'youtube' | 'vimeo' | 'bunny' | null;
  video_id: string | null;
  pdf_path: string | null;
}

export interface LessonNode {
  id: string;
  position: number;
  required: boolean;
  duration_seconds: number | null;
  allow_pdf_download: boolean;
  lesson_translations: LessonTranslation[];
}

export interface ModuleNode {
  id: string;
  position: number;
  release_after_days?: number;
  module_translations: { locale: Locale; title: string }[];
  lessons: LessonNode[];
}

export interface CourseTree extends Omit<CourseSummary, 'modules'> {
  modules: ModuleNode[];
}

export async function fetchCourseTree(slug: string): Promise<CourseTree | null> {
  const { data, error } = await db()
    .from('courses')
    .select(
      `id, slug, level, featured, certificate_enabled, cover_path, course_translations(locale, title, description, cover_path),
       course_categories(category_id),
       modules(id, position, release_after_days, module_translations(locale, title),
         lessons(id, position, required, duration_seconds, allow_pdf_download,
           lesson_translations(locale, title, description, body_md, video_provider, video_id, pdf_path)))`,
    )
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const tree = data as unknown as CourseTree;
  tree.modules.sort((a, b) => a.position - b.position);
  for (const m of tree.modules) m.lessons.sort((a, b) => a.position - b.position);
  return tree;
}

export function flatLessons(tree: CourseTree): LessonNode[] {
  return tree.modules.flatMap((m) => m.lessons);
}

export interface ProgressState {
  lastLessonId: string | null;
  completed: Set<string>;
}

export async function fetchProgress(courseId: string, lessonIds: string[]): Promise<ProgressState> {
  const [enr, prog] = await Promise.all([
    db().from('enrollments').select('last_lesson_id').eq('course_id', courseId).maybeSingle(),
    lessonIds.length
      ? db().from('lesson_progress').select('lesson_id, completed_at').in('lesson_id', lessonIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const completed = new Set(
    ((prog.data ?? []) as { lesson_id: string; completed_at: string | null }[])
      .filter((p) => p.completed_at)
      .map((p) => p.lesson_id),
  );
  return {
    lastLessonId: (enr.data as { last_lesson_id: string | null } | null)?.last_lesson_id ?? null,
    completed,
  };
}

/** Scheduled release of each module for the signed-in student (drip). */
export interface ModuleRelease {
  module_id: string;
  release_after_days: number;
  unlock_at: string;
  released: boolean;
}
export async function fetchRelease(courseId: string): Promise<Map<string, ModuleRelease>> {
  const { data, error } = await db().rpc('my_course_release', { p_course_id: courseId });
  if (error) throw error;
  return new Map(((data ?? []) as ModuleRelease[]).map((r) => [r.module_id, r]));
}

/** Published lesson titles (syllabus), also for lessons whose content is still locked. */
export async function fetchLessonTitles(
  courseId: string,
): Promise<Map<string, { locale: Locale; title: string }[]>> {
  const { data, error } = await db().rpc('course_lesson_titles', { p_course_id: courseId });
  if (error) throw error;
  const out = new Map<string, { locale: Locale; title: string }[]>();
  for (const r of (data ?? []) as { lesson_id: string; locale: Locale; title: string }[]) {
    const list = out.get(r.lesson_id) ?? [];
    list.push({ locale: r.locale, title: r.title });
    out.set(r.lesson_id, list);
  }
  return out;
}

/** Rich content (blocks) of one lesson in one language; null when absent or not visible. */
export async function fetchLessonContent(lessonId: string, locale: Locale): Promise<unknown> {
  const { data, error } = await db()
    .from('lesson_translations')
    .select('content')
    .eq('lesson_id', lessonId)
    .eq('locale', locale)
    .maybeSingle();
  if (error) throw error;
  return (data as { content: unknown } | null)?.content ?? null;
}

export async function startCourse(courseId: string): Promise<void> {
  const { error } = await db().rpc('start_course', { p_course_id: courseId });
  if (error) throw error;
}

export async function saveProgress(
  lessonId: string,
  completed: boolean,
  pdfPage?: number,
): Promise<void> {
  const { error } = await db().rpc('save_lesson_progress', {
    p_lesson_id: lessonId,
    p_position_seconds: 0,
    p_client_seq: Date.now(),
    p_completed: completed,
    ...(pdfPage ? { p_pdf_page: pdfPage } : {}),
  });
  if (error) throw error;
}

export interface MyCourse {
  course_id: string;
  last_lesson_id: string | null;
  last_accessed_at: string | null;
}

export async function fetchMyEnrollments(): Promise<
  (MyCourse & { percent: number; required_lessons: number })[]
> {
  const [enr, prog] = await Promise.all([
    db()
      .from('enrollments')
      .select('course_id, last_lesson_id, last_accessed_at')
      .order('last_accessed_at', { ascending: false, nullsFirst: false }),
    db().from('course_progress').select('course_id, percent, required_lessons'),
  ]);
  if (enr.error) throw enr.error;
  const pct = new Map(
    ((prog.data ?? []) as { course_id: string; percent: number; required_lessons: number }[]).map(
      (p) => [p.course_id, p],
    ),
  );
  return ((enr.data ?? []) as MyCourse[]).map((e) => ({
    ...e,
    percent: pct.get(e.course_id)?.percent ?? 0,
    required_lessons: pct.get(e.course_id)?.required_lessons ?? 0,
  }));
}

/** Decides which lesson opens: never started → first; in progress → last accessed (mission §9.3). */
export function resolveEntryLesson(tree: CourseTree, progress: ProgressState): string | null {
  const lessons = flatLessons(tree);
  if (lessons.length === 0) return null;
  if (progress.lastLessonId && lessons.some((l) => l.id === progress.lastLessonId)) {
    return progress.lastLessonId;
  }
  return lessons[0]?.id ?? null;
}

export function isCourseComplete(tree: CourseTree, progress: ProgressState): boolean {
  const required = flatLessons(tree).filter((l) => l.required);
  return required.length > 0 && required.every((l) => progress.completed.has(l.id));
}

export type AccessState = 'anonymous' | 'granted' | 'waitlist' | 'subscription_required';

/** Server-side gate status (private pre-launch); the RPC never exposes the allowlist itself. */
export async function fetchMyAccess(): Promise<AccessState> {
  const { data, error } = await db().rpc('my_access');
  if (error) throw error;
  return data as AccessState;
}

export async function issueCertificate(courseId: string, locale: string): Promise<string> {
  const { data, error } = await db().rpc('issue_certificate', {
    p_course_id: courseId,
    p_locale: locale,
  });
  if (error) throw error;
  return ((data as { verification_code: string }[])[0] ?? { verification_code: '' })
    .verification_code;
}

export async function verifyCertificate(code: string) {
  const { data, error } = await db().rpc('verify_certificate', { p_code: code });
  if (error) throw error;
  return (
    (
      (data ?? []) as {
        student_name: string;
        course_title: string;
        issued_at: string;
        valid: boolean;
      }[]
    )[0] ?? null
  );
}
