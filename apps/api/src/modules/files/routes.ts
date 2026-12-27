import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { LOCALES, lessonContent, mediaKeysOf } from '@gamepro/shared';
import {
  KEY_PATTERN,
  newObjectKey,
  sniffMime,
  UPLOAD_KINDS,
  type ObjectStorage,
  type UploadKind,
} from './storage';

export interface FilesRepo {
  canManage(userId: string): Promise<boolean>;
  canOperate?(userId: string): Promise<boolean>;
  /** True if any course/lesson still points to the key (deletion would break content). */
  isReferenced(key: string): Promise<boolean>;
  /** Returns the PDF key only if the lesson+translation are published and the user is enrolled. */
  lessonPdfFor(userId: string, lessonId: string, locale: string): Promise<string | null>;
  /** WordPress-migrated courses still without a cover (id + original image URL). */
  /** Covers still to copy from WordPress: the course's own, or one language's (`locale`). */
  wpCoverJobs?(): Promise<{ id: string; url: string; locale?: string }[]>;
  setCoverPath?(courseId: string, key: string, locale?: string): Promise<void>;
  /**
   * Downloads of a lesson for a student: null when the lesson is not published or the user is not
   * enrolled (same rule as the RLS policy lesson_attachments_enrolled). Locale-specific files are
   * returned only for that locale; files without a locale are shared by every language.
   */
  lessonAttachmentsFor?(
    userId: string,
    lessonId: string,
    locale: string,
  ): Promise<Attachment[] | null>;
  /** One attachment (with its storage key) if the user may download it, else null. */
  attachmentFor?(
    userId: string,
    attachmentId: string,
  ): Promise<(Attachment & { file_path: string }) | null>;
  adminListAttachments?(lessonId: string): Promise<(Attachment & { locale: string | null })[]>;
  adminAddAttachment?(row: {
    lesson_id: string;
    locale: string | null;
    file_path: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
  }): Promise<Attachment>;
  /** Deletes the row; returns its storage key (or null when it did not exist). */
  adminRemoveAttachment?(attachmentId: string): Promise<string | null>;
  /**
   * Content document (blocks) of a lesson translation, only if this student may see it now: published,
   * access rule, enrollment rule and scheduled release. Null otherwise.
   */
  lessonContentFor?(userId: string, lessonId: string, locale: string): Promise<unknown>;
  /** Staff preview: content of any translation (drafts included). */
  lessonContentStaff?(lessonId: string, locale: string): Promise<unknown>;
  /** True when sha-256 of the presented ingest token matches an unexpired operator token. */
  ingestTokenValid?(sha256: string): Promise<boolean>;
  /** Operator course import (insert-only, server-side DB function). Returns the new course id. */
  importCourse?(doc: CourseImportDoc): Promise<string>;
}

const locale = z.enum(LOCALES);
const quizTr = z.record(
  locale,
  z.object({ prompt: z.string().min(1).max(2000), explanation: z.string().max(4000).optional() }),
);
const optionTr = z.record(locale, z.object({ label: z.string().min(1).max(1000) }));
/** Shape accepted by PUT /v1/admin/import/course (every lesson's rich content is validated too). */
export const courseImportDoc = z.object({
  course: z.object({
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/),
    level: z.enum(['beginner', 'intermediate', 'advanced']),
    cover_path: z.string().regex(KEY_PATTERN).startsWith('cover/').nullable(),
    certificate_enabled: z.boolean(),
    featured: z.boolean(),
    position: z.number().int().min(0).max(10000),
    category_ids: z.array(z.string().uuid()).max(10),
    translations: z
      .array(
        z.object({ locale, title: z.string().min(1).max(200), description: z.string().max(5000) }),
      )
      .min(1)
      .max(LOCALES.length),
  }),
  modules: z
    .array(
      z.object({
        release_after_days: z.number().int().min(0).max(3650),
        translations: z
          .array(z.object({ locale, title: z.string().min(1).max(200) }))
          .min(1)
          .max(LOCALES.length),
        lessons: z
          .array(
            z.object({
              duration_seconds: z.number().int().min(0).max(86400),
              translations: z
                .array(
                  z.object({
                    locale,
                    title: z.string().min(1).max(200),
                    description: z.string().max(2000).nullable(),
                    transcript: z.string().max(60000).nullable(),
                    content: lessonContent,
                  }),
                )
                .min(1)
                .max(LOCALES.length),
              quiz: z
                .object({
                  pass_percent: z.number().int().min(1).max(100),
                  questions: z
                    .array(
                      z.object({
                        kind: z.enum(['single', 'multiple']),
                        translations: quizTr,
                        options: z
                          .array(z.object({ is_correct: z.boolean(), translations: optionTr }))
                          .min(2)
                          .max(8),
                      }),
                    )
                    .min(1)
                    .max(50),
                })
                .optional(),
            }),
          )
          .min(1)
          .max(100),
      }),
    )
    .min(1)
    .max(50),
});
export type CourseImportDoc = z.infer<typeof courseImportDoc>;

/** Signed lesson media URLs last long enough for a full video with seeking; keys stay private. */
export const MEDIA_URL_TTL = 6 * 3600;

export interface Attachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

/** Display names keep letters (any language), digits, spaces and . _ - ( ). */
export const attachmentName = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[\p{L}\p{N} ._()-]+$/u);

/**
 * Only the old WordPress uploads folder is accepted as a cover source (no SSRF: fixed https host,
 * fixed path prefix, no redirects, size and real-signature checks before anything is stored).
 */
export function isAllowedWpCoverUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === 'https:' &&
      u.hostname === 'hub.gamepro.academy' &&
      u.port === '' &&
      u.username === '' &&
      u.password === '' &&
      u.pathname.startsWith('/wp-content/uploads/') &&
      !u.pathname.includes('..') &&
      /\.(jpe?g|png|webp|avif)$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

export async function fetchWpCover(
  raw: string,
  fetcher: typeof fetch = fetch,
): Promise<{ bytes: Uint8Array; contentType: string } | { error: string }> {
  if (!isAllowedWpCoverUrl(raw)) return { error: 'url_not_allowed' };
  const res = await fetcher(raw, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  if (res.status !== 200) return { error: `http_${res.status}` };
  const declared = Number(res.headers.get('content-length') ?? '0');
  if (declared > UPLOAD_KINDS.cover.max) return { error: 'too_large' };
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > UPLOAD_KINDS.cover.max) return { error: 'too_large' };
  const real = sniffMime(bytes);
  if (!real || !(UPLOAD_KINDS.cover.types as readonly string[]).includes(real))
    return { error: 'not_an_image' };
  return { bytes, contentType: real };
}

const uploadInput = z.object({
  kind: z.enum(Object.keys(UPLOAD_KINDS) as [UploadKind, ...UploadKind[]]),
  contentType: z.string().max(100),
  size: z.number().int().positive(),
});

export function fileRoutes(
  app: FastifyInstance,
  storage: ObjectStorage | null,
  repo: FilesRepo,
): void {
  const ready = () => {
    if (!storage) throw Object.assign(new Error('storage_not_configured'), { statusCode: 503 });
    return storage;
  };

  app.post('/v1/admin/uploads', { preHandler: app.requireUser }, async (req, reply) => {
    if (!req.user || !(await repo.canManage(req.user.id)))
      return reply.code(403).send({ error: 'forbidden' });
    const body = uploadInput.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' });
    const rule = UPLOAD_KINDS[body.data.kind];
    if (!(rule.types as readonly string[]).includes(body.data.contentType)) {
      return reply.code(415).send({ error: 'unsupported_type' });
    }
    if (body.data.size > rule.max)
      return reply.code(413).send({ error: 'too_large', max: rule.max });
    const s = ready();
    const key = newObjectKey(body.data.kind, body.data.contentType);
    const url = await s.presignPut(key, body.data.contentType, body.data.size);
    return { key, url, expiresIn: 300 };
  });

  /**
   * One-shot migration helper: copies the original WordPress cover of every migrated course that
   * has none yet into the private bucket. Idempotent (courses that already have a cover are skipped).
   */
  app.post('/v1/admin/import/wp-covers', { preHandler: app.requireUser }, async (req, reply) => {
    if (!req.user || !(await repo.canManage(req.user.id)))
      return reply.code(403).send({ error: 'forbidden' });
    if (!repo.wpCoverJobs || !repo.setCoverPath)
      return reply.code(501).send({ error: 'unavailable' });
    const s = ready();
    const jobs = await repo.wpCoverJobs();
    const results: { id: string; locale?: string; ok: boolean; error?: string }[] = [];
    for (const job of jobs) {
      const ref = job.locale ? { id: job.id, locale: job.locale } : { id: job.id };
      try {
        const got = await fetchWpCover(job.url);
        if ('error' in got) {
          results.push({ ...ref, ok: false, error: got.error });
          continue;
        }
        const key = newObjectKey('cover', got.contentType);
        const put = await fetch(await s.presignPut(key, got.contentType, got.bytes.byteLength), {
          method: 'PUT',
          headers: {
            'content-type': got.contentType,
            'content-length': String(got.bytes.byteLength),
          },
          body: got.bytes,
        });
        if (!put.ok) {
          results.push({ ...ref, ok: false, error: `r2_${put.status}` });
          continue;
        }
        await repo.setCoverPath(job.id, key, job.locale);
        results.push({ ...ref, ok: true });
      } catch (e) {
        results.push({ ...ref, ok: false, error: e instanceof Error ? e.name : 'error' });
      }
    }
    req.log.info(
      { imported: results.filter((r) => r.ok).length, total: results.length },
      'wp covers',
    );
    return { total: results.length, imported: results.filter((r) => r.ok).length, results };
  });

  /** After the browser PUT: verify real signature and size; delete the object if it lies. */
  app.post('/v1/admin/uploads/confirm', { preHandler: app.requireUser }, async (req, reply) => {
    if (!req.user || !(await repo.canManage(req.user.id)))
      return reply.code(403).send({ error: 'forbidden' });
    const body = z
      .object({ key: z.string().regex(KEY_PATTERN), kind: uploadInput.shape.kind })
      .safeParse(req.body);
    if (!body.success || !body.data.key.startsWith(`${body.data.kind}/`)) {
      return reply.code(400).send({ error: 'invalid_input' });
    }
    const s = ready();
    const obj = await s.head(body.data.key, 16);
    if (!obj) return reply.code(404).send({ error: 'not_found' });
    const rule = UPLOAD_KINDS[body.data.kind];
    const real = sniffMime(obj.bytes);
    if (!real || !(rule.types as readonly string[]).includes(real) || obj.size > rule.max) {
      await s.remove(body.data.key);
      return reply.code(422).send({ error: 'content_mismatch' });
    }
    return { key: body.data.key, contentType: real, size: obj.size };
  });

  /**
   * Operational self-test (settings.manage): real round-trip against R2 using the same code paths
   * as the browser flow — signed PUT, signature sniff, signed GET, unsigned GET must fail, delete.
   */
  app.post('/v1/admin/storage/selftest', { preHandler: app.requireUser }, async (req, reply) => {
    const allowed = req.user && repo.canOperate ? await repo.canOperate(req.user.id) : false;
    if (!allowed) return reply.code(403).send({ error: 'forbidden' });
    const s = ready();
    const steps: Record<string, unknown> = {};
    const pdf = new TextEncoder().encode('%PDF-1.4\n% GamePro Academy selftest\n%%EOF');
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const fake = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    for (const [name, kind, type, bytes] of [
      ['pdf', 'pdf', 'application/pdf', pdf],
      ['image', 'cover', 'image/png', png],
      ['disguised', 'pdf', 'application/pdf', fake],
    ] as const) {
      const key = newObjectKey(kind, type);
      const put = await fetch(await s.presignPut(key, type, bytes.byteLength), {
        method: 'PUT',
        body: bytes,
        headers: { 'content-type': type },
      });
      const head = await s.head(key, 16);
      const sniffed = head ? sniffMime(head.bytes) : null;
      const accepted = sniffed === type;
      const signedGet = accepted ? (await fetch(await s.presignGet(key))).status : null;
      const unsigned = await s.unsignedStatus(key);
      await s.remove(key);
      const afterDelete = await s.head(key, 1);
      steps[name] = {
        put: put.status,
        sniffed,
        accepted,
        signedGet,
        unsignedGet: unsigned,
        deleted: afterDelete === null,
      };
    }
    const ok =
      (steps.pdf as { accepted: boolean; signedGet: number }).accepted &&
      (steps.pdf as { signedGet: number }).signedGet === 200 &&
      (steps.image as { accepted: boolean }).accepted &&
      !(steps.disguised as { accepted: boolean }).accepted &&
      Object.values(steps).every((v) => {
        const x = v as { unsignedGet: number; deleted: boolean; put: number };
        return x.put === 200 && x.unsignedGet >= 400 && x.deleted;
      });
    return { ok, at: new Date().toISOString(), steps };
  });

  /** Controlled deletion: staff only, server-generated keys only, never while referenced. */
  app.delete('/v1/admin/uploads', { preHandler: app.requireUser }, async (req, reply) => {
    if (!req.user || !(await repo.canManage(req.user.id)))
      return reply.code(403).send({ error: 'forbidden' });
    const body = z.object({ key: z.string().regex(KEY_PATTERN) }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' });
    if (await repo.isReferenced(body.data.key)) return reply.code(409).send({ error: 'in_use' });
    await ready().remove(body.data.key);
    return { ok: true };
  });

  /**
   * Course covers are not secret. A page with course rails loads ~25 covers at once, so this route
   * has its own, larger rate-limit bucket, and recently served covers are kept in a small in-memory
   * cache (keys are immutable UUIDs, so a cached cover can never be stale).
   */
  const coverCache = new Map<string, { bytes: Uint8Array; type: string }>();
  const COVER_CACHE_MAX = 64;
  app.get(
    '/v1/public/covers/*',
    { config: { rateLimit: { max: 3000, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const key = `cover/${(req.params as { '*': string })['*']}`;
      if (!KEY_PATTERN.test(key)) return reply.code(404).send({ error: 'not_found' });
      const s = ready();
      if (s.get) {
        // Served from the API origin (no expiring third-party URL; cacheable forever: keys are UUIDs
        // and never rewritten). Only real images are ever sent, whatever the stored metadata says.
        let hit = coverCache.get(key);
        if (!hit) {
          const bytes = await s.get(key);
          if (!bytes) return reply.code(404).send({ error: 'not_found' });
          const sniffed = sniffMime(bytes);
          if (!sniffed || !(UPLOAD_KINDS.cover.types as readonly string[]).includes(sniffed))
            return reply.code(404).send({ error: 'not_found' });
          hit = { bytes, type: sniffed };
          if (coverCache.size >= COVER_CACHE_MAX) {
            const oldest = coverCache.keys().next().value;
            if (oldest) coverCache.delete(oldest);
          }
          coverCache.set(key, hit);
        }
        const { bytes, type } = hit;
        return reply
          .header('content-type', type)
          .header('cache-control', 'public, max-age=31536000, immutable')
          .header('x-content-type-options', 'nosniff')
          .header('cross-origin-resource-policy', 'cross-origin')
          .send(Buffer.from(bytes));
      }
      const url = await s.presignGet(key);
      return reply.header('cache-control', 'public, max-age=60').redirect(url, 302);
    },
  );

  /**
   * Rich lesson media: the student receives signed URLs only for the keys referenced by the lesson
   * translation they may see now (same rule as the lesson content, scheduled release included).
   */
  app.get('/v1/lessons/:id/media', { preHandler: app.requireUser }, async (req, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    const query = z.object({ locale: z.enum(LOCALES) }).safeParse(req.query);
    if (!params.success || !query.success) return reply.code(400).send({ error: 'invalid_input' });
    if (!req.user || !repo.lessonContentFor) return reply.code(404).send({ error: 'not_found' });
    let content = await repo.lessonContentFor(req.user.id, params.data.id, query.data.locale);
    if (!content && repo.lessonContentStaff && (await repo.canManage(req.user.id))) {
      content = await repo.lessonContentStaff(params.data.id, query.data.locale);
    }
    if (!content) return reply.code(404).send({ error: 'not_found' });
    const s = ready();
    const keys = mediaKeysOf(content).filter((k) => KEY_PATTERN.test(k) && k.startsWith('media/'));
    const urls: Record<string, string> = {};
    for (const k of keys) urls[k] = await s.presignGet(k, undefined, 'inline', MEDIA_URL_TTL);
    return reply
      .header('cache-control', 'private, no-store')
      .send({ urls, expiresIn: MEDIA_URL_TTL });
  });

  /**
   * Operator media ingest (batch production of course media): raw bytes, one-time token checked by its
   * sha-256 against the database, real signature sniffed, server-generated key. Never used by browsers.
   */
  void app.register(async (scope) => {
    scope.addContentTypeParser(
      'application/octet-stream',
      { parseAs: 'buffer', bodyLimit: UPLOAD_KINDS.media.max },
      (_req, body, done) => done(null, body),
    );
    const ingestAuthorized = async (token: unknown) => {
      if (
        typeof token !== 'string' ||
        token.length < 32 ||
        token.length > 200 ||
        !repo.ingestTokenValid
      )
        return false;
      return repo.ingestTokenValid(createHash('sha256').update(token).digest('hex'));
    };
    scope.put(
      '/v1/admin/import/course',
      { bodyLimit: 8 * 1024 * 1024, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
      async (req, reply) => {
        if (!(await ingestAuthorized(req.headers['x-ingest-token'])) || !repo.importCourse)
          return reply.code(401).send({ error: 'unauthorized' });
        const doc = courseImportDoc.safeParse(req.body);
        if (!doc.success)
          return reply.code(400).send({
            error: 'invalid_input',
            issues: doc.error.issues.slice(0, 5).map((i) => i.path.join('.')),
          });
        try {
          const id = await repo.importCourse(doc.data);
          req.log.info({ courseId: id, slug: doc.data.course.slug }, 'course imported');
          return reply.code(201).send({ id });
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (code === '23505') return reply.code(409).send({ error: 'slug_exists' });
          throw e;
        }
      },
    );
    scope.put(
      '/v1/admin/media',
      { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const token = req.headers['x-ingest-token'];
        if (
          typeof token !== 'string' ||
          token.length < 32 ||
          token.length > 200 ||
          !repo.ingestTokenValid
        )
          return reply.code(401).send({ error: 'unauthorized' });
        const sha = createHash('sha256').update(token).digest('hex');
        if (!(await repo.ingestTokenValid(sha)))
          return reply.code(401).send({ error: 'unauthorized' });
        const bytes = req.body as Buffer | undefined;
        if (!bytes || !Buffer.isBuffer(bytes) || bytes.byteLength === 0)
          return reply.code(400).send({ error: 'invalid_input' });
        // `?kind=cover` stores a course cover (served by /v1/public/covers); default is lesson media.
        const kind =
          (req.query as { kind?: unknown } | undefined)?.kind === 'cover' ? 'cover' : 'media';
        if (bytes.byteLength > UPLOAD_KINDS[kind].max)
          return reply.code(413).send({ error: 'too_large' });
        const real = sniffMime(new Uint8Array(bytes.subarray(0, 16)));
        if (!real || !(UPLOAD_KINDS[kind].types as readonly string[]).includes(real))
          return reply.code(415).send({ error: 'unsupported_type' });
        const s = ready();
        const key = newObjectKey(kind, real);
        const put = await fetch(await s.presignPut(key, real, bytes.byteLength), {
          method: 'PUT',
          headers: { 'content-type': real, 'content-length': String(bytes.byteLength) },
          body: new Uint8Array(bytes),
        });
        if (!put.ok) return reply.code(502).send({ error: `storage_${put.status}` });
        req.log.info({ key, size: bytes.byteLength, type: real }, 'media ingested');
        return reply.code(201).send({ key, contentType: real, size: bytes.byteLength });
      },
    );
  });

  /** Private PDF delivery: authorization in the DB, short-lived signed URL, bucket never public. */
  app.get('/v1/lessons/:id/pdf', { preHandler: app.requireUser }, async (req, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    const query = z.object({ locale: z.enum(LOCALES) }).safeParse(req.query);
    if (!params.success || !query.success) return reply.code(400).send({ error: 'invalid_input' });
    const key = req.user
      ? await repo.lessonPdfFor(req.user.id, params.data.id, query.data.locale)
      : null;
    if (!key || !KEY_PATTERN.test(key)) return reply.code(404).send({ error: 'not_found' });
    return { url: await ready().presignGet(key, 'aula.pdf'), expiresIn: 120 };
  });

  // ---------------------------------------------------------------------------
  // Lesson downloads (private bucket; short-lived signed URLs; enrollment-checked).
  // ---------------------------------------------------------------------------
  app.get('/v1/lessons/:id/attachments', { preHandler: app.requireUser }, async (req, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    const query = z.object({ locale: z.enum(LOCALES) }).safeParse(req.query);
    if (!params.success || !query.success) return reply.code(400).send({ error: 'invalid_input' });
    if (!req.user || !repo.lessonAttachmentsFor)
      return reply.code(404).send({ error: 'not_found' });
    const list = await repo.lessonAttachmentsFor(req.user.id, params.data.id, query.data.locale);
    if (!list) return reply.code(404).send({ error: 'not_found' });
    return { attachments: list };
  });

  app.get('/v1/attachments/:id/url', { preHandler: app.requireUser }, async (req, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_input' });
    if (!req.user || !repo.attachmentFor) return reply.code(404).send({ error: 'not_found' });
    const row = await repo.attachmentFor(req.user.id, params.data.id);
    if (!row || !KEY_PATTERN.test(row.file_path) || !row.file_path.startsWith('attachment/'))
      return reply.code(404).send({ error: 'not_found' });
    const url = await ready().presignGet(row.file_path, row.file_name, 'attachment');
    return reply.header('cache-control', 'no-store').send({ url, expiresIn: 120 });
  });

  app.get(
    '/v1/admin/lessons/:id/attachments',
    { preHandler: app.requireUser },
    async (req, reply) => {
      if (!req.user || !(await repo.canManage(req.user.id)))
        return reply.code(403).send({ error: 'forbidden' });
      const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
      if (!params.success) return reply.code(400).send({ error: 'invalid_input' });
      if (!repo.adminListAttachments) return reply.code(501).send({ error: 'unavailable' });
      return { attachments: await repo.adminListAttachments(params.data.id) };
    },
  );

  app.post(
    '/v1/admin/lessons/:id/attachments',
    { preHandler: app.requireUser },
    async (req, reply) => {
      if (!req.user || !(await repo.canManage(req.user.id)))
        return reply.code(403).send({ error: 'forbidden' });
      const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
      const body = z
        .object({
          key: z.string().regex(KEY_PATTERN),
          file_name: attachmentName,
          locale: z.enum(LOCALES).nullable().default(null),
        })
        .safeParse(req.body);
      if (!params.success || !body.success || !body.data.key.startsWith('attachment/'))
        return reply.code(400).send({ error: 'invalid_input' });
      if (!repo.adminAddAttachment) return reply.code(501).send({ error: 'unavailable' });
      // Type and size come from the stored bytes, never from the client.
      const head = await ready().head(body.data.key, 16);
      if (!head) return reply.code(404).send({ error: 'not_found' });
      const mime = sniffMime(head.bytes);
      if (!mime || !(UPLOAD_KINDS.attachment.types as readonly string[]).includes(mime))
        return reply.code(422).send({ error: 'content_mismatch' });
      if (head.size <= 0 || head.size > UPLOAD_KINDS.attachment.max)
        return reply.code(413).send({ error: 'too_large' });
      const row = await repo.adminAddAttachment({
        lesson_id: params.data.id,
        locale: body.data.locale,
        file_path: body.data.key,
        file_name: body.data.file_name,
        mime_type: mime,
        size_bytes: head.size,
      });
      return reply.code(201).send(row);
    },
  );

  app.delete('/v1/admin/attachments/:id', { preHandler: app.requireUser }, async (req, reply) => {
    if (!req.user || !(await repo.canManage(req.user.id)))
      return reply.code(403).send({ error: 'forbidden' });
    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_input' });
    if (!repo.adminRemoveAttachment) return reply.code(501).send({ error: 'unavailable' });
    const key = await repo.adminRemoveAttachment(params.data.id);
    if (!key) return reply.code(404).send({ error: 'not_found' });
    if (KEY_PATTERN.test(key) && !(await repo.isReferenced(key))) await ready().remove(key);
    return reply.code(204).send();
  });
}
