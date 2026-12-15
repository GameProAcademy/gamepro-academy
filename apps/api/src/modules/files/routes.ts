import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LOCALES } from '@gamepro/shared';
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
  /** True if any course/lesson still points to the key (deletion would break content). */
  isReferenced(key: string): Promise<boolean>;
  /** Returns the PDF key only if the lesson+translation are published and the user is enrolled. */
  lessonPdfFor(userId: string, lessonId: string, locale: string): Promise<string | null>;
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

  /** Course covers are not secret: redirect to a short-lived signed URL (bucket stays private). */
  app.get('/v1/public/covers/*', async (req, reply) => {
    const key = `cover/${(req.params as { '*': string })['*']}`;
    if (!KEY_PATTERN.test(key)) return reply.code(404).send({ error: 'not_found' });
    const url = await ready().presignGet(key);
    return reply.header('cache-control', 'public, max-age=60').redirect(url, 302);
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
}
