import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app';
import { loadEnv } from '../../env';
import { fakeRepo } from '../../test-utils';
import type { AdminRepo } from './repo';

const COURSE = '11111111-1111-4111-8111-111111111111';
const auth = { authorization: 'Bearer good' };

async function make(repo: AdminRepo) {
  return buildApp({
    env: loadEnv({ NODE_ENV: 'test' }),
    verifyToken: async (t) => {
      if (t === 'good') return { id: '00000000-0000-4000-8000-000000000001' };
      throw new Error('bad');
    },
    repo,
    checkDatabase: async () => true,
  });
}

describe('admin routes — authorization', () => {
  it('401 without token, 403 for student, permission resolved server-side', async () => {
    const repo = fakeRepo();
    const app = await make(repo);
    expect((await app.inject({ url: '/v1/admin/courses' })).statusCode).toBe(401);
    const res = await app.inject({ url: '/v1/admin/courses', headers: auth });
    expect(res.statusCode).toBe(403);
    expect(repo.hasPermission).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      'courses.manage',
    );
  });

  it('stats needs analytics.read', async () => {
    const repo = fakeRepo({ hasPermission: async (_u, p) => p === 'courses.manage' });
    const app = await make(repo);
    expect((await app.inject({ url: '/v1/admin/stats', headers: auth })).statusCode).toBe(403);
  });
});

describe('admin routes — deleting a course for good', () => {
  const usage = { slug: 'curso-x', modules: 1, lessons: 2, students: 3, certificates: 0 };
  const call = async (repo: AdminRepo, slug = 'curso-x') =>
    (await make(repo)).inject({
      method: 'DELETE',
      url: `/v1/admin/courses/${COURSE}/permanent?slug=${slug}`,
      headers: auth,
    });

  it('deletes and audits what went away', async () => {
    const repo = fakeRepo({ hasPermission: async () => true, courseUsage: async () => usage });
    expect((await call(repo)).statusCode).toBe(200);
    expect(repo.remove).toHaveBeenCalledWith('courses', COURSE);
    expect(repo.audit).toHaveBeenCalledWith(
      expect.any(String),
      'delete',
      'course',
      COURSE,
      expect.objectContaining({ slug: 'curso-x', students: 3 }),
    );
  });

  it('refuses who only manages courses, a wrong slug and a course with certificates', async () => {
    const editor = fakeRepo({
      hasPermission: async (_u, p) => p === 'courses.manage',
      courseUsage: async () => usage,
    });
    expect((await call(editor)).statusCode).toBe(403);
    const admin = fakeRepo({ hasPermission: async () => true, courseUsage: async () => usage });
    expect((await call(admin, 'outro')).json().error).toBe('slug_mismatch');
    const certified = fakeRepo({
      hasPermission: async () => true,
      courseUsage: async () => ({ ...usage, certificates: 1 }),
    });
    const res = await call(certified);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('has_certificates');
    const gone = fakeRepo({ hasPermission: async () => true, courseUsage: async () => null });
    expect((await call(gone)).statusCode).toBe(404);
    for (const r of [editor, admin, certified, gone]) expect(r.remove).not.toHaveBeenCalled();
  });
});

describe('admin routes — courses', () => {
  const staff = () => fakeRepo({ hasPermission: async () => true });

  it('creates course with translations and audits', async () => {
    const repo = staff();
    const app = await make(repo);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/admin/courses',
      headers: auth,
      payload: { slug: 'in-game-1', translations: { 'pt-BR': { title: 'In-Game 1' } } },
    });
    expect(res.statusCode).toBe(201);
    expect(repo.insert).toHaveBeenCalledWith(
      'courses',
      expect.objectContaining({ slug: 'in-game-1' }),
    );
    expect(repo.upsertTranslations).toHaveBeenCalledWith(
      'course_translations',
      'course_id',
      expect.any(String),
      [expect.objectContaining({ locale: 'pt-BR', title: 'In-Game 1', status: 'draft' })],
    );
    expect(repo.audit).toHaveBeenCalled();
  });

  it('refuses to publish without published pt-BR', async () => {
    const app = await make(staff());
    const res = await app.inject({
      method: 'POST',
      url: '/v1/admin/courses',
      headers: auth,
      payload: {
        slug: 'x-curso',
        status: 'published',
        translations: { en: { title: 'X', status: 'published' } },
      },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe('primary_locale_required');
  });

  it('rejects invalid slug and unknown fields types', async () => {
    const app = await make(staff());
    const res = await app.inject({
      method: 'POST',
      url: '/v1/admin/courses',
      headers: auth,
      payload: { slug: 'Not Valid' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects non-uuid ids (ID manipulation)', async () => {
    const app = await make(staff());
    const res = await app.inject({ url: '/v1/admin/courses/1%20or%201=1', headers: auth });
    expect(res.statusCode).toBe(400);
  });

  it('stores a cover per language, clears it with null and refuses foreign paths', async () => {
    const repo = staff();
    const app = await make(repo);
    const key = 'cover/2026/12/00000000-0000-0000-0000-000000000001.jpg';
    const patch = (en: string, fr: string | null = null) =>
      app.inject({
        method: 'PATCH',
        url: `/v1/admin/courses/${COURSE}`,
        headers: auth,
        payload: {
          translations: {
            en: { title: 'Mindset', status: 'published', cover_path: en },
            fr: { title: 'Mentalité', status: 'published', cover_path: fr },
          },
        },
      });
    expect((await patch(key)).statusCode).toBe(200);
    expect(repo.upsertTranslations).toHaveBeenCalledWith(
      'course_translations',
      'course_id',
      COURSE,
      [
        expect.objectContaining({ locale: 'en', cover_path: key }),
        expect.objectContaining({ locale: 'fr', cover_path: null }),
      ],
    );
    expect((await patch('https://example.com/x.jpg')).statusCode).toBe(400);
    expect((await patch(key.replace('cover/', 'pdf/'))).statusCode).toBe(400);
    expect(repo.upsertTranslations).toHaveBeenCalledTimes(1);
  });

  it('archives instead of deleting', async () => {
    const repo = staff();
    const app = await make(repo);
    await app.inject({ method: 'DELETE', url: `/v1/admin/courses/${COURSE}`, headers: auth });
    expect(repo.update).toHaveBeenCalledWith('courses', COURSE, { status: 'archived' });
    expect(repo.remove).not.toHaveBeenCalled();
  });
});

describe('admin routes — lessons', () => {
  it('stores parsed video id per language, never the raw URL or HTML', async () => {
    const upsert = vi.fn(async () => undefined);
    const app = await make(
      fakeRepo({ hasPermission: async () => true, upsertTranslations: upsert }),
    );
    const res = await app.inject({
      method: 'POST',
      url: `/v1/admin/modules/${COURSE}/lessons`,
      headers: auth,
      payload: {
        translations: {
          'pt-BR': {
            title: 'Aula',
            video_url: 'https://geo.dailymotion.com/player/xppp6.html?video=k276ctrd41mvNRDceuE',
          },
          en: {
            title: 'Lesson',
            video_provider: 'youtube',
            video_url: 'https://youtu.be/dQw4w9WgXcQ',
          },
        },
      },
    });
    expect(res.statusCode).toBe(201);
    const rows = (upsert.mock.calls[0] as unknown[])[3] as Record<string, unknown>[];
    expect(rows).toEqual([
      expect.objectContaining({
        locale: 'pt-BR',
        video_provider: 'dailymotion',
        video_id: 'k276ctrd41mvNRDceuE',
      }),
      expect.objectContaining({ locale: 'en', video_provider: 'youtube', video_id: 'dQw4w9WgXcQ' }),
    ]);
    for (const r of rows) expect(r).not.toHaveProperty('video_url');
  });

  it('422 on embed HTML instead of URL', async () => {
    const app = await make(fakeRepo({ hasPermission: async () => true }));
    const res = await app.inject({
      method: 'POST',
      url: `/v1/admin/modules/${COURSE}/lessons`,
      headers: auth,
      payload: {
        translations: {
          'pt-BR': { title: 'A', video_url: '<iframe src="https://dai.ly/x8abc12">' },
        },
      },
    });
    expect(res.statusCode).toBe(422);
  });

  it('reorder validates uuid list', async () => {
    const repo = fakeRepo({ hasPermission: async () => true });
    const app = await make(repo);
    const bad = await app.inject({
      method: 'PUT',
      url: `/v1/admin/modules/${COURSE}/lessons/order`,
      headers: auth,
      payload: { ids: ['nope'] },
    });
    expect(bad.statusCode).toBe(400);
    const ok = await app.inject({
      method: 'PUT',
      url: `/v1/admin/modules/${COURSE}/lessons/order`,
      headers: auth,
      payload: { ids: [COURSE] },
    });
    expect(ok.statusCode).toBe(200);
    expect(repo.reorder).toHaveBeenCalledWith('lessons', COURSE, [COURSE]);
  });
});

describe('admin routes — quizzes and pages', () => {
  const LESSON = '22222222-2222-4222-8222-222222222222';
  const PAGE = '33333333-3333-4333-8333-333333333333';
  const opt = (label: string, is_correct: boolean) => ({
    is_correct,
    translations: { 'pt-BR': { label } },
  });

  it('quiz: student 403, invalid quiz 400 before any write, valid quiz saved and audited', async () => {
    const student = fakeRepo();
    expect(
      (
        await (
          await make(student)
        ).inject({
          method: 'PUT',
          url: `/v1/admin/lessons/${LESSON}/quiz`,
          headers: auth,
          payload: { questions: [] },
        })
      ).statusCode,
    ).toBe(403);
    const repo = fakeRepo({ hasPermission: async () => true, parentOf: async () => 'm' });
    const app = await make(repo);
    const bad = await app.inject({
      method: 'PUT',
      url: `/v1/admin/lessons/${LESSON}/quiz`,
      headers: auth,
      payload: {
        questions: [
          {
            kind: 'single',
            translations: { 'pt-BR': { prompt: 'P' } },
            options: [opt('a', true), opt('b', true)],
          },
        ],
      },
    });
    expect(bad.statusCode).toBe(400);
    expect(repo.saveQuiz).not.toHaveBeenCalled();
    const ok = await app.inject({
      method: 'PUT',
      url: `/v1/admin/lessons/${LESSON}/quiz`,
      headers: auth,
      payload: {
        pass_percent: 80,
        questions: [
          {
            kind: 'single',
            translations: { 'pt-BR': { prompt: 'P' } },
            options: [opt('a', true), opt('b', false)],
          },
        ],
      },
    });
    expect(ok.statusCode).toBe(200);
    expect(repo.saveQuiz).toHaveBeenCalledWith(
      LESSON,
      expect.objectContaining({ pass_percent: 80 }),
    );
    expect(repo.audit).toHaveBeenCalledWith(expect.any(String), 'save', 'quiz', LESSON, {
      questions: 1,
    });
  });

  it('pages need pages.manage; unsafe links and unknown blocks are rejected', async () => {
    const onlyCourses = fakeRepo({ hasPermission: async (_u, p) => p === 'courses.manage' });
    expect(
      (await (await make(onlyCourses)).inject({ url: '/v1/admin/pages', headers: auth }))
        .statusCode,
    ).toBe(403);
    const repo = fakeRepo({ hasPermission: async () => true });
    const app = await make(repo);
    const put = (document: unknown) =>
      app.inject({
        method: 'PUT',
        url: `/v1/admin/pages/${PAGE}`,
        headers: auth,
        payload: { locale: 'pt-BR', title: 'Página', document, publish: true },
      });
    expect(
      (
        await put({
          version: 1,
          blocks: [{ id: 'h', type: 'hero', title: 'x', cta_href: 'javascript:alert(1)' }],
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await put({ version: 1, blocks: [{ id: 'h', type: 'html', html: '<script>' }] })).statusCode,
    ).toBe(400);
    expect(repo.savePage).not.toHaveBeenCalled();
    const ok = await put({
      version: 1,
      blocks: [{ id: 'h', type: 'hero', title: 'Oi', cta_href: '/courses' }],
    });
    expect(ok.statusCode).toBe(200);
    expect(repo.setPageStatus).toHaveBeenCalledWith(PAGE, 'published');
  });
});

describe('admin routes — learning tracks', () => {
  const TRACK = '22222222-2222-4222-8222-222222222222';
  const staff = () => fakeRepo({ hasPermission: async () => true });

  it('students cannot manage tracks', async () => {
    const app = await make(fakeRepo());
    for (const [method, url] of [
      ['GET', '/v1/admin/tracks'],
      ['POST', '/v1/admin/tracks'],
      ['DELETE', `/v1/admin/tracks/${TRACK}`],
      ['PUT', `/v1/admin/tracks/${TRACK}/courses`],
    ] as const) {
      expect((await app.inject({ method, url, headers: auth, payload: {} })).statusCode).toBe(403);
    }
  });

  it('creates a track with a slug derived from the pt-BR name', async () => {
    const repo = staff();
    const app = await make(repo);
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/tracks',
      headers: auth,
      payload: { names: { 'pt-BR': 'Treinamento Counter-Strike', en: 'Counter-Strike Training' } },
    });
    expect(r.statusCode).toBe(201);
    expect(repo.createTrack).toHaveBeenCalledWith({
      slug: 'treinamento-counter-strike',
      names: { 'pt-BR': 'Treinamento Counter-Strike', en: 'Counter-Strike Training' },
    });
    expect(repo.audit).toHaveBeenCalled();
  });

  it('requires the pt-BR name', async () => {
    const app = await make(staff());
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/tracks',
      headers: auth,
      payload: { names: { en: 'Only English' } },
    });
    expect(r.statusCode).toBe(400);
  });

  it('replaces the courses of a track (deduplicated, uuids only)', async () => {
    const repo = staff();
    const app = await make(repo);
    const ok = await app.inject({
      method: 'PUT',
      url: `/v1/admin/tracks/${TRACK}/courses`,
      headers: auth,
      payload: { ids: [COURSE, COURSE] },
    });
    expect(ok.statusCode).toBe(200);
    expect(repo.setTrackCourses).toHaveBeenCalledWith(TRACK, [COURSE]);
    const bad = await app.inject({
      method: 'PUT',
      url: `/v1/admin/tracks/${TRACK}/courses`,
      headers: auth,
      payload: { ids: ['x'] },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('sets the tracks of a course and reorders tracks', async () => {
    const repo = staff();
    const app = await make(repo);
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: `/v1/admin/courses/${COURSE}/tracks`,
          headers: auth,
          payload: { ids: [TRACK] },
        })
      ).statusCode,
    ).toBe(200);
    expect(repo.setCourseTracks).toHaveBeenCalledWith(COURSE, [TRACK]);
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/v1/admin/tracks/order',
          headers: auth,
          payload: { ids: [TRACK] },
        })
      ).statusCode,
    ).toBe(200);
    expect(repo.reorderTracks).toHaveBeenCalledWith([TRACK]);
  });

  it('delete answers 404 for an unknown track', async () => {
    const app = await make(
      fakeRepo({ hasPermission: async () => true, removeTrack: async () => false }),
    );
    const r = await app.inject({
      method: 'DELETE',
      url: `/v1/admin/tracks/${TRACK}`,
      headers: auth,
    });
    expect(r.statusCode).toBe(404);
  });
});

describe('admin routes — quizzes', () => {
  const LESSON = '33333333-3333-4333-8333-333333333333';
  const MODULE = '44444444-4444-4444-8444-444444444444';
  const staff = (o = {}) => fakeRepo({ hasPermission: async () => true, ...o });

  it('students cannot list, create or delete quizzes', async () => {
    const app = await make(fakeRepo());
    for (const [method, url] of [
      ['GET', '/v1/admin/quizzes'],
      ['POST', '/v1/admin/quizzes'],
      ['DELETE', `/v1/admin/quizzes/${LESSON}`],
    ] as const) {
      expect((await app.inject({ method, url, headers: auth, payload: {} })).statusCode).toBe(403);
    }
  });

  it('creates a draft final-quiz module and lesson titled in every locale', async () => {
    const repo = staff({
      translationsOf: vi.fn(async () => [
        { locale: 'pt-BR' as const, status: 'published', title: 'C' },
      ]),
      insert: vi.fn().mockResolvedValueOnce({ id: MODULE }).mockResolvedValueOnce({ id: LESSON }),
      nextPosition: vi.fn(async () => 5),
    });
    const app = await make(repo);
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/quizzes',
      headers: auth,
      payload: { course_id: COURSE },
    });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toEqual({ lesson_id: LESSON, module_id: MODULE });
    expect(repo.insert).toHaveBeenNthCalledWith(1, 'modules', {
      course_id: COURSE,
      position: 5,
      status: 'draft',
    });
    expect(repo.insert).toHaveBeenNthCalledWith(2, 'lessons', {
      module_id: MODULE,
      position: 1,
      status: 'draft',
      required: true,
    });
    const lessonRows = (repo.upsertTranslations as ReturnType<typeof vi.fn>).mock.calls[1]?.[3];
    expect(lessonRows).toHaveLength(5);
    expect(repo.audit).toHaveBeenCalled();
  });

  it('404 for an unknown course and 400 for a bad id', async () => {
    const app = await make(staff());
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/admin/quizzes',
          headers: auth,
          payload: { course_id: COURSE },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/admin/quizzes',
          headers: auth,
          payload: { course_id: 'x' },
        })
      ).statusCode,
    ).toBe(400);
  });

  it('deletes only the quiz by default', async () => {
    const repo = staff({ parentOf: vi.fn(async () => MODULE) });
    const app = await make(repo);
    const r = await app.inject({
      method: 'DELETE',
      url: `/v1/admin/quizzes/${LESSON}`,
      headers: auth,
    });
    expect(r.statusCode).toBe(200);
    expect(repo.saveQuiz).toHaveBeenCalledWith(LESSON, {
      pass_percent: 70,
      max_attempts: null,
      questions: [],
    });
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('with ?lesson=1 also removes the lesson and the module left empty', async () => {
    const repo = staff({ parentOf: vi.fn(async () => MODULE), countLessons: vi.fn(async () => 0) });
    const app = await make(repo);
    const r = await app.inject({
      method: 'DELETE',
      url: `/v1/admin/quizzes/${LESSON}?lesson=1`,
      headers: auth,
    });
    expect(r.json()).toEqual({ ok: true, removed_lesson: true, removed_module: true });
    expect(repo.remove).toHaveBeenCalledWith('lessons', LESSON);
    expect(repo.remove).toHaveBeenCalledWith('modules', MODULE);
  });

  it('keeps the module when other lessons remain; 404 for an unknown lesson', async () => {
    const repo = staff({ parentOf: vi.fn(async () => MODULE), countLessons: vi.fn(async () => 2) });
    const app = await make(repo);
    const r = await app.inject({
      method: 'DELETE',
      url: `/v1/admin/quizzes/${LESSON}?lesson=1`,
      headers: auth,
    });
    expect(r.json()).toEqual({ ok: true, removed_lesson: true, removed_module: false });
    const none = await make(staff());
    expect(
      (await none.inject({ method: 'DELETE', url: `/v1/admin/quizzes/${LESSON}`, headers: auth }))
        .statusCode,
    ).toBe(404);
  });
});
