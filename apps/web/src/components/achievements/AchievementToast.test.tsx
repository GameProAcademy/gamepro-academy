import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import type { Gamification } from '../../lib/gamification';
import type * as GamificationModule from '../../lib/gamification';

const base: Gamification = {
  xp: 20,
  facts: {
    lessons: 1,
    quizzes_passed: 0,
    quizzes_perfect: 0,
    courses: 0,
    certificates: 0,
    active_days: 1,
  },
  badges: {
    first_lesson: true,
    ten_lessons: false,
    first_quiz: false,
    perfect_quiz: false,
    first_course: false,
    three_courses: false,
    certified: false,
    regular: false,
  },
  leaderboard_opt_in: false,
};
let next = base;
vi.mock('../../lib/gamification', async (orig) => {
  const mod = await orig<typeof GamificationModule>();
  return { ...mod, fetchGamification: vi.fn(async () => next) };
});
const { AchievementWatcher } = await import('./AchievementToast');

function mount(qc: QueryClient) {
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AchievementWatcher userId="u1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => window.localStorage.clear());

describe('AchievementWatcher', () => {
  it('first visit only remembers; a newly earned achievement pops up with XP and "View achievements"', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mount(qc);
    await act(async () => {
      await qc.refetchQueries({ queryKey: ['gamification'] });
    });
    // Conquistas que já existiam não aparecem.
    expect(document.querySelector('[data-achievement-toast]')).toBeNull();
    expect(
      JSON.parse(window.localStorage.getItem('gp.academy.achievements.u1') ?? '{}').badges,
    ).toEqual(['first_lesson']);

    next = { ...base, xp: 70, badges: { ...base.badges, first_quiz: true } };
    await act(async () => {
      await qc.refetchQueries({ queryKey: ['gamification'] });
    });
    const toast = document.querySelector('[data-achievement-toast="first_quiz"]');
    expect(toast).not.toBeNull();
    expect(
      screen.getByRole('button', { name: /achievements|conquistas|logros|succès/i }),
    ).toBeTruthy();
    // Mostrado uma vez: recarregar de novo não repete.
    await act(async () => {
      await qc.refetchQueries({ queryKey: ['gamification'] });
    });
    expect(document.querySelectorAll('[data-achievement-toast]')).toHaveLength(1);
  });
});
