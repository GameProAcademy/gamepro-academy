import { describe, expect, it } from 'vitest';
import { levelOf } from './gamification';

describe('levelOf', () => {
  it('maps XP to level and progress to next', () => {
    expect(levelOf(0)).toMatchObject({ level: 1, next: 100, percent: 0 });
    expect(levelOf(175)).toMatchObject({ level: 2, floor: 100, next: 250, percent: 50 });
    expect(levelOf(5000)).toMatchObject({ level: 10, next: null, percent: 100 });
    expect(levelOf(99999).level).toBe(10);
  });
});
