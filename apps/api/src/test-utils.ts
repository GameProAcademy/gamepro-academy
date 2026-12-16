import { vi } from 'vitest';
import type { AdminRepo } from './modules/admin/repo';

export function fakeRepo(overrides: Partial<AdminRepo> = {}): AdminRepo {
  return {
    hasPermission: vi.fn(async () => false),
    permissionsOf: vi.fn(async () => []),
    audit: vi.fn(async () => undefined),
    stats: vi.fn(async () => ({})),
    listCourses: vi.fn(async () => []),
    getCourseTree: vi.fn(async () => null),
    insert: vi.fn(async () => ({ id: '00000000-0000-0000-0000-0000000000aa' })),
    update: vi.fn(async () => true),
    remove: vi.fn(async () => true),
    upsertTranslations: vi.fn(async () => undefined),
    translationsOf: vi.fn(async () => []),
    nextPosition: vi.fn(async () => 1),
    reorder: vi.fn(async () => undefined),
    parentOf: vi.fn(async () => null),
    getQuiz: vi.fn(async () => null),
    saveQuiz: vi.fn(async () => undefined),
    listQuizzes: vi.fn(async () => []),
    countLessons: vi.fn(async () => 0),
    listPages: vi.fn(async () => []),
    createPage: vi.fn(async () => ({ id: '00000000-0000-0000-0000-0000000000bb' })),
    getPage: vi.fn(async () => null),
    savePage: vi.fn(async () => ({ version_id: '00000000-0000-0000-0000-0000000000cc' })),
    setPageStatus: vi.fn(async () => true),
    removePage: vi.fn(async () => true),
    listTracks: vi.fn(async () => []),
    createTrack: vi.fn(async () => ({ id: '00000000-0000-0000-0000-0000000000dd' })),
    updateTrack: vi.fn(async () => true),
    removeTrack: vi.fn(async () => true),
    reorderTracks: vi.fn(async () => undefined),
    setTrackCourses: vi.fn(async () => undefined),
    setCourseTracks: vi.fn(async () => undefined),
    ...overrides,
  };
}
