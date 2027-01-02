import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  courseDeleteQuery,
  courseInput,
  coursePatch,
  lessonInput,
  lessonPatch,
  moduleInput,
  modulePatch,
  pageDocument,
  pageSaveInput,
  pageSlug,
  parseVideoUrl,
  primaryReadyForPublish,
  quizInput,
  reorderInput,
  idListInput,
  FINAL_QUIZ_TITLES,
  quizDeleteQuery,
  quizLessonCreateInput,
  slugify,
  trackInput,
  trackPatch,
  type Locale,
} from '@gamepro/shared';
import type { AdminRepo, TranslationRow } from './repo';

const idParam = z.object({ id: z.string().uuid() });

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields?: unknown,
  ) {
    super(code);
  }
}

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    throw new HttpError(
      400,
      'invalid_input',
      r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

/** Converts lesson translation input into DB rows; video URLs are parsed server-side, never trusted. */
function lessonRows(
  translations: Record<string, z.infer<typeof lessonInput>['translations'][Locale]>,
): TranslationRow[] {
  return Object.entries(translations).map(([locale, tr]) => {
    if (!tr) throw new HttpError(400, 'invalid_input');
    const { video_url, video_provider, ...rest } = tr;
    let video: { video_provider: string | null; video_id: string | null } = {
      video_provider: null,
      video_id: null,
    };
    if (video_url) {
      const parsed = parseVideoUrl(video_provider ?? 'dailymotion', video_url);
      if (!parsed) {
        throw new HttpError(422, 'unrecognized_video_url', [
          { path: `translations.${locale}.video_url`, message: 'Link de vídeo não reconhecido.' },
        ]);
      }
      video = { video_provider: parsed.provider, video_id: parsed.videoId };
    }
    return { locale: locale as Locale, ...rest, ...video };
  });
}

function simpleRows(translations: Record<string, unknown>): TranslationRow[] {
  return Object.entries(translations).map(
    ([locale, tr]) => ({ locale, ...(tr as object) }) as TranslationRow,
  );
}

function merged(existing: TranslationRow[], incoming: TranslationRow[]) {
  const map: Partial<Record<Locale, { status: string; title: string }>> = {};
  for (const r of [...existing, ...incoming]) map[r.locale] = { status: r.status, title: r.title };
  return map;
}

export function adminRoutes(app: FastifyInstance, repo: AdminRepo): void {
  const can =
    (permission: string) =>
    async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
      await app.requireUser(req, reply);
      if (reply.sent) return;
      if (!req.user || !(await repo.hasPermission(req.user.id, permission))) {
        return reply.code(403).send({ error: 'forbidden' });
      }
    };
  const manage = { preHandler: can('courses.manage') };
  const actor = (req: FastifyRequest) => req.user?.id ?? 'unknown';

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.status).send({ error: err.code, fields: err.fields });
    }
    const pg = err as { code?: string };
    if (pg.code === '23505') return reply.code(409).send({ error: 'conflict' });
    if (pg.code === '23503') return reply.code(409).send({ error: 'in_use' });
    if (pg.code === '22023') return reply.code(400).send({ error: 'invalid_input' });
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) return reply.code(429).send({ error: 'rate_limited' });
    if (status === 503) return reply.code(503).send({ error: (err as Error).message });
    if (status && status >= 400 && status < 500)
      return reply.code(status).send({ error: 'bad_request' });
    app.log.error({ err }, 'unhandled');
    return reply.code(500).send({ error: 'internal' });
  });

  app.get('/v1/admin/stats', { preHandler: can('analytics.read') }, async () => repo.stats());

  app.get('/v1/admin/courses', manage, async () => ({ courses: await repo.listCourses() }));

  app.get('/v1/admin/courses/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const course = await repo.getCourseTree(id);
    return course ? { course } : reply.code(404).send({ error: 'not_found' });
  });

  app.post('/v1/admin/courses', manage, async (req, reply) => {
    const body = parse(courseInput, req.body);
    const rows = simpleRows(body.translations);
    if (body.status === 'published' && !primaryReadyForPublish(merged([], rows))) {
      throw new HttpError(422, 'primary_locale_required');
    }
    const { translations: _t, ...course } = body;
    const created = await repo.insert('courses', course);
    await repo.upsertTranslations('course_translations', 'course_id', created.id, rows);
    await repo.audit(actor(req), 'create', 'course', created.id, { slug: body.slug });
    return reply.code(201).send(created);
  });

  app.patch('/v1/admin/courses/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(coursePatch, req.body);
    const rows = simpleRows(body.translations ?? {});
    if (body.status === 'published') {
      const existing = await repo.translationsOf('course_translations', 'course_id', id);
      if (!primaryReadyForPublish(merged(existing, rows))) {
        throw new HttpError(422, 'primary_locale_required');
      }
    }
    const { translations: _t, ...patch } = body;
    if (!(await repo.update('courses', id, patch)))
      return reply.code(404).send({ error: 'not_found' });
    await repo.upsertTranslations('course_translations', 'course_id', id, rows);
    await repo.audit(actor(req), 'update', 'course', id, { fields: Object.keys(body) });
    return { ok: true };
  });

  app.delete('/v1/admin/courses/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    // Archives: hides the course and keeps everything. Deleting for good is the route below.
    if (!(await repo.update('courses', id, { status: 'archived' }))) {
      return reply.code(404).send({ error: 'not_found' });
    }
    await repo.audit(actor(req), 'archive', 'course', id);
    return { ok: true };
  });

  // Deleting for good (owner, 2027-01-02). `settings.manage` belongs to the admin role only: instructors and
  // editors can archive, not delete.
  const adminOnly = { preHandler: can('settings.manage') };

  app.get('/v1/admin/courses/:id/usage', adminOnly, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const usage = await repo.courseUsage(id);
    return usage ? { usage } : reply.code(404).send({ error: 'not_found' });
  });

  app.delete('/v1/admin/courses/:id/permanent', adminOnly, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const { slug } = parse(courseDeleteQuery, req.query);
    const usage = await repo.courseUsage(id);
    if (!usage) return reply.code(404).send({ error: 'not_found' });
    if (slug !== usage.slug) throw new HttpError(422, 'slug_mismatch');
    // Issued certificates stay verifiable: the database refuses the delete too (on delete restrict).
    if (usage.certificates > 0) throw new HttpError(409, 'has_certificates');
    // Modules, lessons, quizzes, enrollments and progress go with it (on delete cascade).
    if (!(await repo.remove('courses', id))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'delete', 'course', id, { ...usage });
    return { ok: true };
  });

  app.post('/v1/admin/courses/:id/modules', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(moduleInput, req.body);
    const position = await repo.nextPosition('modules', 'course_id', id);
    const created = await repo.insert('modules', { course_id: id, position, status: body.status });
    await repo.upsertTranslations(
      'module_translations',
      'module_id',
      created.id,
      simpleRows(body.translations),
    );
    await repo.audit(actor(req), 'create', 'module', created.id, { course_id: id });
    return reply.code(201).send(created);
  });

  app.patch('/v1/admin/modules/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(modulePatch, req.body);
    const { translations, ...patch } = body;
    if (!(await repo.update('modules', id, patch)))
      return reply.code(404).send({ error: 'not_found' });
    await repo.upsertTranslations(
      'module_translations',
      'module_id',
      id,
      simpleRows(translations ?? {}),
    );
    await repo.audit(actor(req), 'update', 'module', id);
    return { ok: true };
  });

  app.delete('/v1/admin/modules/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    if (!(await repo.remove('modules', id))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'delete', 'module', id);
    return { ok: true };
  });

  app.put('/v1/admin/courses/:id/modules/order', manage, async (req) => {
    const { id } = parse(idParam, req.params);
    const { ids } = parse(reorderInput, req.body);
    await repo.reorder('modules', id, ids);
    await repo.audit(actor(req), 'reorder', 'course_modules', id);
    return { ok: true };
  });

  app.post('/v1/admin/modules/:id/lessons', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(lessonInput, req.body);
    const rows = lessonRows(body.translations);
    if (body.status === 'published' && !primaryReadyForPublish(merged([], rows))) {
      throw new HttpError(422, 'primary_locale_required');
    }
    const position = await repo.nextPosition('lessons', 'module_id', id);
    const { translations: _t, ...lesson } = body;
    const created = await repo.insert('lessons', { ...lesson, module_id: id, position });
    await repo.upsertTranslations('lesson_translations', 'lesson_id', created.id, rows);
    await repo.audit(actor(req), 'create', 'lesson', created.id, { module_id: id });
    return reply.code(201).send(created);
  });

  app.patch('/v1/admin/lessons/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(lessonPatch, req.body);
    const rows = lessonRows(body.translations ?? {});
    if (body.status === 'published') {
      const existing = await repo.translationsOf('lesson_translations', 'lesson_id', id);
      if (!primaryReadyForPublish(merged(existing, rows))) {
        throw new HttpError(422, 'primary_locale_required');
      }
    }
    const { translations: _t, ...patch } = body;
    if (!(await repo.update('lessons', id, patch)))
      return reply.code(404).send({ error: 'not_found' });
    await repo.upsertTranslations('lesson_translations', 'lesson_id', id, rows);
    await repo.audit(actor(req), 'update', 'lesson', id, { fields: Object.keys(body) });
    return { ok: true };
  });

  app.post('/v1/admin/lessons/:id/duplicate', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const moduleId = await repo.parentOf('lessons', id);
    if (!moduleId) return reply.code(404).send({ error: 'not_found' });
    const tree = (await repo.translationsOf('lesson_translations', 'lesson_id', id)).map((t) => {
      const {
        lesson_id: _l,
        updated_at: _u,
        ...rest
      } = t as TranslationRow & {
        lesson_id?: string;
        updated_at?: string;
      };
      return { ...rest, status: 'draft', title: `${rest.title} (cópia)`.slice(0, 200) };
    });
    const position = await repo.nextPosition('lessons', 'module_id', moduleId);
    const created = await repo.insert('lessons', {
      module_id: moduleId,
      position,
      status: 'draft',
    });
    await repo.upsertTranslations('lesson_translations', 'lesson_id', created.id, tree);
    await repo.audit(actor(req), 'duplicate', 'lesson', created.id, { from: id });
    return reply.code(201).send(created);
  });

  app.delete('/v1/admin/lessons/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    if (!(await repo.remove('lessons', id))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'delete', 'lesson', id);
    return { ok: true };
  });

  app.put('/v1/admin/modules/:id/lessons/order', manage, async (req) => {
    const { id } = parse(idParam, req.params);
    const { ids } = parse(reorderInput, req.body);
    await repo.reorder('lessons', id, ids);
    await repo.audit(actor(req), 'reorder', 'module_lessons', id);
    return { ok: true };
  });

  /* ------------------------------------------------------------------ quizzes (per lesson) */

  app.get('/v1/admin/quizzes', manage, async () => ({ quizzes: await repo.listQuizzes() }));

  // New "final quiz": a draft module + draft lesson at the end of the course, titled in every
  // locale. The admin fills the questions and publishes from Admin › Cursos › Quizzes.
  app.post('/v1/admin/quizzes', manage, async (req, reply) => {
    const { course_id } = parse(quizLessonCreateInput, req.body);
    const course = await repo.translationsOf('course_translations', 'course_id', course_id);
    if (course.length === 0) return reply.code(404).send({ error: 'not_found' });
    const position = await repo.nextPosition('modules', 'course_id', course_id);
    const mod = await repo.insert('modules', { course_id, position, status: 'draft' });
    await repo.upsertTranslations(
      'module_translations',
      'module_id',
      mod.id,
      Object.entries(FINAL_QUIZ_TITLES.module).map(([locale, title]) => ({
        locale: locale as TranslationRow['locale'],
        status: 'published',
        title,
      })),
    );
    const lesson = await repo.insert('lessons', {
      module_id: mod.id,
      position: 1,
      status: 'draft',
      required: true,
    });
    await repo.upsertTranslations(
      'lesson_translations',
      'lesson_id',
      lesson.id,
      Object.entries(FINAL_QUIZ_TITLES.lesson).map(([locale, title]) => ({
        locale: locale as TranslationRow['locale'],
        status: 'published',
        title,
      })),
    );
    await repo.audit(actor(req), 'create', 'quiz_lesson', lesson.id, {
      course_id,
      module_id: mod.id,
    });
    return reply.code(201).send({ lesson_id: lesson.id, module_id: mod.id });
  });

  // Removes the quiz (attempt history is kept). With ?lesson=1 also removes the lesson, and the
  // module too when it is left without lessons.
  app.delete('/v1/admin/quizzes/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const { lesson } = parse(quizDeleteQuery, req.query);
    const moduleId = await repo.parentOf('lessons', id);
    if (!moduleId) return reply.code(404).send({ error: 'not_found' });
    await repo.saveQuiz(id, { pass_percent: 70, max_attempts: null, questions: [] });
    let removedLesson = false;
    let removedModule = false;
    if (lesson === '1') {
      removedLesson = await repo.remove('lessons', id);
      if (removedLesson && (await repo.countLessons(moduleId)) === 0) {
        removedModule = await repo.remove('modules', moduleId);
      }
    }
    await repo.audit(actor(req), 'delete', 'quiz', id, {
      lesson: removedLesson,
      module: removedModule,
    });
    return { ok: true, removed_lesson: removedLesson, removed_module: removedModule };
  });

  app.get('/v1/admin/lessons/:id/quiz', manage, async (req) => {
    const { id } = parse(idParam, req.params);
    return { quiz: await repo.getQuiz(id) };
  });

  app.put('/v1/admin/lessons/:id/quiz', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(quizInput, req.body);
    if (!(await repo.parentOf('lessons', id))) return reply.code(404).send({ error: 'not_found' });
    await repo.saveQuiz(id, body);
    await repo.audit(actor(req), body.questions.length ? 'save' : 'delete', 'quiz', id, {
      questions: body.questions.length,
    });
    return { ok: true };
  });

  /* -------------------------------------------------------------------- page builder */

  const pages = { preHandler: can('pages.manage') };

  // ------------------------------------------------------------- learning tracks (trilhas)
  app.get('/v1/admin/tracks', manage, async () => ({ tracks: await repo.listTracks() }));

  app.post('/v1/admin/tracks', manage, async (req, reply) => {
    const body = parse(trackInput, req.body);
    const slug = body.slug ?? slugify(body.names['pt-BR'] ?? '');
    if (!/^[a-z0-9-]{2,64}$/.test(slug)) throw new HttpError(400, 'invalid_input');
    const { id } = await repo.createTrack({ slug, names: body.names as Record<string, string> });
    await repo.audit(actor(req), 'track.create', 'category', id, { slug });
    return reply.code(201).send({ id, slug });
  });

  app.put('/v1/admin/tracks/order', manage, async (req) => {
    const { ids } = parse(reorderInput, req.body);
    await repo.reorderTracks(ids);
    await repo.audit(actor(req), 'track.reorder', 'category', ids[0] ?? '', { count: ids.length });
    return { ok: true };
  });

  app.patch('/v1/admin/tracks/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(trackPatch, req.body);
    const patch: { slug?: string; names?: Record<string, string> } = {};
    if (body.slug) patch.slug = body.slug;
    if (body.names) {
      if (!body.names['pt-BR']) throw new HttpError(400, 'invalid_input');
      patch.names = body.names as Record<string, string>;
    }
    if (!(await repo.updateTrack(id, patch))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'track.update', 'category', id, patch);
    return { ok: true };
  });

  app.delete('/v1/admin/tracks/:id', manage, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    if (!(await repo.removeTrack(id))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'track.delete', 'category', id);
    return reply.code(204).send();
  });

  app.put('/v1/admin/tracks/:id/courses', manage, async (req) => {
    const { id } = parse(idParam, req.params);
    const { ids } = parse(idListInput, req.body);
    await repo.setTrackCourses(id, [...new Set(ids)]);
    await repo.audit(actor(req), 'track.courses', 'category', id, { count: ids.length });
    return { ok: true };
  });

  app.put('/v1/admin/courses/:id/tracks', manage, async (req) => {
    const { id } = parse(idParam, req.params);
    const { ids } = parse(idListInput, req.body);
    await repo.setCourseTracks(id, [...new Set(ids)]);
    await repo.audit(actor(req), 'course.tracks', 'course', id, { count: ids.length });
    return { ok: true };
  });

  app.get('/v1/admin/pages', pages, async () => ({ pages: await repo.listPages() }));

  app.post('/v1/admin/pages', pages, async (req, reply) => {
    const { slug } = parse(z.object({ slug: pageSlug }), req.body);
    const created = await repo.createPage(slug, actor(req));
    await repo.audit(actor(req), 'create', 'page', created.id, { slug });
    return reply.code(201).send(created);
  });

  app.get('/v1/admin/pages/:id', pages, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const page = await repo.getPage(id);
    return page ? page : reply.code(404).send({ error: 'not_found' });
  });

  app.put('/v1/admin/pages/:id', pages, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(pageSaveInput, req.body);
    // Re-validated explicitly: the document is the only rich content reaching public pages.
    parse(pageDocument, body.document);
    const saved = await repo.savePage(id, body, actor(req));
    if (!saved) return reply.code(404).send({ error: 'not_found' });
    if (body.publish) await repo.setPageStatus(id, 'published');
    await repo.audit(actor(req), body.publish ? 'publish' : 'save', 'page', id, {
      locale: body.locale,
      blocks: body.document.blocks.length,
    });
    return saved;
  });

  app.patch('/v1/admin/pages/:id', pages, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const { status } = parse(
      z.object({ status: z.enum(['draft', 'published', 'archived']) }),
      req.body,
    );
    if (!(await repo.setPageStatus(id, status)))
      return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'status', 'page', id, { status });
    return { ok: true };
  });

  app.delete('/v1/admin/pages/:id', pages, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    if (!(await repo.removePage(id))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'delete', 'page', id);
    return { ok: true };
  });

  app.get('/v1/me', { preHandler: app.requireUser }, async (req) => ({
    id: req.user?.id,
    permissions: req.user ? await repo.permissionsOf(req.user.id) : [],
  }));
}
