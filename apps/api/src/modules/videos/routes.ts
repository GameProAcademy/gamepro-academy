import type { FastifyInstance } from 'fastify';
import { embedUrl, parseVideoUrl, videoInputSchema } from '@gamepro/shared';

export function videoRoutes(app: FastifyInstance): void {
  /** Validates an admin-supplied video URL and returns the normalized id. */
  app.post('/v1/videos/parse', { preHandler: app.requireStaff }, async (req, reply) => {
    const body = videoInputSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' });
    const parsed = parseVideoUrl(body.data.provider, body.data.url);
    if (!parsed) return reply.code(422).send({ error: 'unrecognized_video_url' });
    return { ...parsed, embedUrl: embedUrl(parsed) };
  });
}
