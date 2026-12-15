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
    ...overrides,
  };
}
