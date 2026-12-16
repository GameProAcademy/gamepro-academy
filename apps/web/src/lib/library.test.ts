import { describe, expect, it } from 'vitest';
import { courseState, fileExt, formatBytes, type LibraryEntry } from './library';

const base: LibraryEntry = {
  course_id: 'c',
  enrolled_at: '2026-12-16T00:00:00Z',
  last_lesson_id: null,
  last_accessed_at: null,
  total_lessons: 4,
  completed_lessons: 0,
  required_lessons: 4,
  completed_required: 0,
  percent: 0,
  next_lesson_id: 'l1',
  completed_at: null,
  certificate_code: null,
};

describe('courseState', () => {
  it('no library row → not started', () => expect(courseState(undefined)).toBe('not_started'));
  it('enrolled but nothing opened → not started', () =>
    expect(courseState(base)).toBe('not_started'));
  it('a lesson opened → in progress', () =>
    expect(courseState({ ...base, last_lesson_id: 'l1' })).toBe('in_progress'));
  it('completion date from the server wins', () =>
    expect(courseState({ ...base, last_lesson_id: 'l4', completed_at: '2026-12-16' })).toBe(
      'completed',
    ));
});

describe('download formatting', () => {
  it('formats sizes per locale', () => {
    expect(formatBytes(512, 'en')).toBe('512 B');
    expect(formatBytes(1536, 'pt-BR')).toBe('1,5 KB');
    expect(formatBytes(5 * 1024 * 1024, 'fr')).toBe('5 MB');
  });
  it('extension from name, then MIME', () => {
    expect(fileExt('Mapa Mirage.pdf', 'application/pdf')).toBe('PDF');
    expect(fileExt('pack', 'application/zip')).toBe('ZIP');
  });
});
