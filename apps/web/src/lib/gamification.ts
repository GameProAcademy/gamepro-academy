import { db } from './supabase';

export const BADGES = [
  'first_lesson',
  'ten_lessons',
  'first_quiz',
  'perfect_quiz',
  'first_course',
  'three_courses',
  'certified',
  'regular',
] as const;
export type BadgeId = (typeof BADGES)[number];

/** Level thresholds (cumulative XP). Same table documented in docs/product/GAMIFICATION.md. */
export const LEVELS = [0, 100, 250, 500, 900, 1400, 2000, 2800, 3800, 5000] as const;

export function levelOf(xp: number) {
  let level = 1;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= (LEVELS[i] ?? 0)) level = i + 1;
  const floor = LEVELS[level - 1] ?? 0;
  const next = LEVELS[level] ?? null;
  const percent = next === null ? 100 : Math.round((100 * (xp - floor)) / (next - floor));
  return { level, floor, next, percent };
}

export interface Gamification {
  xp: number;
  facts: {
    lessons: number;
    quizzes_passed: number;
    quizzes_perfect: number;
    courses: number;
    certificates: number;
    active_days: number;
  };
  badges: Record<BadgeId, boolean>;
  leaderboard_opt_in: boolean;
}

export async function fetchGamification(): Promise<Gamification> {
  const { data, error } = await db().rpc('my_gamification');
  if (error) throw error;
  return data as Gamification;
}

export async function fetchLeaderboard(limit = 10) {
  const { data, error } = await db().rpc('leaderboard', { p_limit: limit });
  if (error) throw error;
  return (data ?? []) as { rank: number; display_name: string; xp: number; is_me: boolean }[];
}

export async function fetchMyCertificates() {
  const { data, error } = await db()
    .from('certificates')
    .select('verification_code, course_title, issued_at, revoked_at')
    .order('issued_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as {
    verification_code: string;
    course_title: string;
    issued_at: string;
    revoked_at: string | null;
  }[];
}
