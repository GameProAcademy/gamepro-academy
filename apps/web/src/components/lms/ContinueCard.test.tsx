import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import { ContinueCard } from './LibraryParts';
import type { CourseSummary } from '../../lib/catalog';
import type { LibraryEntry } from '../../lib/library';

const course: CourseSummary = {
  id: 'c1',
  slug: 'cs2-pro',
  level: null,
  featured: false,
  cover_path: null,
  course_translations: [{ locale: 'pt-BR', title: 'CS2 PRO', description: null }],
  modules: [],
} as unknown as CourseSummary;
const entry: LibraryEntry = {
  course_id: 'c1',
  enrolled_at: '2026-12-01',
  last_lesson_id: 'l1',
  last_accessed_at: null,
  total_lessons: 10,
  completed_lessons: 3,
  required_lessons: 10,
  completed_required: 3,
  percent: 30,
  next_lesson_id: 'l2',
  completed_at: null,
  certificate_code: null,
};

describe('ContinueCard', () => {
  it('links the whole card to the next lesson', () => {
    render(
      <MemoryRouter>
        <ContinueCard course={course} entry={entry} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'CS2 PRO' }).getAttribute('href')).toBe(
      '/learn/cs2-pro/l2',
    );
  });

  it('lets clicks on the "Continue" pill and the progress bar reach the card link', () => {
    // The pill and the bar are positioned, so they paint above the link's full-card overlay;
    // without pointer-events:none a click there lands on a plain <span> and nothing happens.
    const { container } = render(
      <MemoryRouter>
        <ContinueCard course={course} entry={entry} />
      </MemoryRouter>,
    );
    const pill = [...container.querySelectorAll('span')].find((s) =>
      s.className.includes('bg-lime-brand'),
    );
    expect(pill).toBeTruthy();
    expect(pill?.closest('.pointer-events-none')).not.toBeNull();
    expect(pill?.closest('a')).toBeNull();
  });
});
