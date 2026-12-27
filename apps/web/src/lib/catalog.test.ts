import { describe, expect, it } from 'vitest';
import { coverPathFor } from './catalog';

const KEY = 'cover/2026/12/00000000-0000-0000-0000-000000000001.jpg';
const EN = 'cover/2026/12/00000000-0000-0000-0000-000000000002.jpg';

describe('coverPathFor', () => {
  const course = {
    cover_path: KEY,
    course_translations: [
      { locale: 'pt-BR' as const, title: 'Mentalidade' },
      { locale: 'en' as const, title: 'Mindset', cover_path: EN },
    ],
  };

  it('uses the translation cover for that exact language', () => {
    expect(coverPathFor(course, 'en')).toBe(EN);
  });

  it('falls back to the course cover when the language has none', () => {
    expect(coverPathFor(course, 'pt-BR')).toBe(KEY);
    expect(coverPathFor(course, 'fr')).toBe(KEY);
  });

  it('works without translations and without any cover', () => {
    expect(coverPathFor({ cover_path: KEY }, 'en')).toBe(KEY);
    expect(coverPathFor({ cover_path: null, course_translations: [] }, 'en')).toBeNull();
  });
});
