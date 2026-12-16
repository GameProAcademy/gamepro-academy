import type { Locale } from '@gamepro/shared';
import { api } from './api';
import { db } from './supabase';
import { pick, type CourseSummary } from './catalog';

/** One row per enrolled course, computed by the database from the student's real progress. */
export interface LibraryEntry {
  course_id: string;
  enrolled_at: string;
  last_lesson_id: string | null;
  last_accessed_at: string | null;
  total_lessons: number;
  completed_lessons: number;
  required_lessons: number;
  completed_required: number;
  percent: number;
  next_lesson_id: string | null;
  completed_at: string | null;
  certificate_code: string | null;
}

export type CourseState = 'not_started' | 'in_progress' | 'completed';

export async function fetchMyLibrary(): Promise<LibraryEntry[]> {
  const { data, error } = await db().rpc('my_library');
  if (error) throw error;
  return (data ?? []) as LibraryEntry[];
}

/**
 * Course state for the library. Enrolment alone (opening the course page) is not "started":
 * a course is in progress once at least one lesson was opened.
 */
export function courseState(entry: LibraryEntry | undefined): CourseState {
  if (!entry) return 'not_started';
  if (entry.completed_at) return 'completed';
  if (entry.last_lesson_id || entry.completed_lessons > 0) return 'in_progress';
  return 'not_started';
}

/** Titles of a few lessons (e.g. "next lesson" on continue cards) in the visitor's language. */
export async function fetchLessonTitles(ids: string[], lang: string): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await db()
    .from('lesson_translations')
    .select('lesson_id, locale, title')
    .in('lesson_id', ids);
  if (error) throw error;
  const rows = (data ?? []) as { lesson_id: string; locale: Locale; title: string }[];
  const byLesson = new Map<string, { locale: Locale; title: string }[]>();
  for (const r of rows) byLesson.set(r.lesson_id, [...(byLesson.get(r.lesson_id) ?? []), r]);
  return new Map([...byLesson].map(([id, trs]) => [id, pick(trs, lang)?.title ?? '']));
}

export async function fetchQuizLessons(courseId: string): Promise<Set<string>> {
  const { data, error } = await db().rpc('course_quiz_lessons', { p_course_id: courseId });
  if (error) throw error;
  return new Set(((data ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id));
}

export interface Category {
  id: string;
  slug: string;
  names: Partial<Record<Locale, string>>;
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await db().from('categories').select('id, slug, names').order('position');
  if (error) throw error;
  return (data ?? []) as Category[];
}

export function categoryName(c: Category, lang: string): string {
  return c.names[lang as Locale] ?? c.names['pt-BR'] ?? Object.values(c.names)[0] ?? c.slug;
}

export function courseCategoryIds(course: CourseSummary): string[] {
  return (course.course_categories ?? []).map((cc) => cc.category_id);
}

// ---------------------------------------------------------------------------------------------
// Lesson downloads (private bucket: the API checks enrolment and returns 120 s signed URLs).
// ---------------------------------------------------------------------------------------------
export interface LessonAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export async function fetchAttachments(lessonId: string, locale: string) {
  const r = await api<{ attachments: LessonAttachment[] }>(
    `/v1/lessons/${lessonId}/attachments?locale=${encodeURIComponent(locale)}`,
  );
  return r.attachments;
}

export async function downloadAttachment(id: string): Promise<void> {
  const { url } = await api<{ url: string }>(`/v1/attachments/${id}/url`);
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function formatBytes(n: number, lang: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits: i === 0 ? 0 : 1 }).format(v)} ${units[i]}`;
}

export function fileExt(name: string, mime: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name);
  if (m?.[1]) return m[1].toUpperCase();
  return (mime.split('/')[1] ?? 'file').toUpperCase();
}
