import { db } from './supabase';

export interface QuizOption {
  id: string;
  label: string | null;
}
export interface QuizQuestion {
  id: string;
  kind: 'single' | 'multiple';
  prompt: string | null;
  options: QuizOption[];
}
export interface StudentQuiz {
  pass_percent: number;
  max_attempts: number | null;
  attempts_used: number;
  best_percent: number | null;
  passed: boolean;
  questions: QuizQuestion[];
}
export interface QuizResult {
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  attempts_used: number;
  max_attempts: number | null;
  pass_percent: number;
  results: {
    question_id: string;
    correct: boolean;
    correct_option_ids: string[] | null;
    explanation: string | null;
  }[];
}

/** Questions without correctness (server never sends it before grading). Null = lesson has no quiz. */
export async function fetchQuiz(lessonId: string, locale: string): Promise<StudentQuiz | null> {
  const { data, error } = await db().rpc('get_quiz', { p_lesson_id: lessonId, p_locale: locale });
  if (error) throw error;
  return (data as StudentQuiz | null) ?? null;
}

export async function submitQuiz(
  lessonId: string,
  answers: Record<string, string[]>,
  locale: string,
): Promise<QuizResult> {
  const { data, error } = await db().rpc('submit_quiz', {
    p_lesson_id: lessonId,
    p_answers: answers,
    p_locale: locale,
  });
  if (error) throw error;
  return data as QuizResult;
}
