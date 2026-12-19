import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { Env } from './env';
import { bearerToken, type AuthUser, type TokenVerifier } from './lib/auth';
import { adminRoutes } from './modules/admin/routes';
import type { AdminRepo } from './modules/admin/repo';
import { fileRoutes, type FilesRepo } from './modules/files/routes';
import type { ObjectStorage } from './modules/files/storage';
import { videoRoutes } from './modules/videos/routes';
import { studentRoutes } from './modules/students/routes';
import { backchannelRoutes, type Backchannel } from './modules/identity/backchannel';
import type { StudentsRepo } from './modules/students/repo';

declare module 'fastify' {
  interface FastifyInstance {
    requireUser: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireStaff: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    user?: AuthUser;
  }
}

export interface AppDeps {
  env: Env;
  verifyToken: TokenVerifier;
  repo: AdminRepo;
  storage?: ObjectStorage | null;
  files?: FilesRepo;
  students?: StudentsRepo;
  checkDatabase: () => Promise<boolean>;
  /** GamePro ID back-channel logout (null when the database is not configured). */
  backchannel?: Backchannel | null;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: deps.env.NODE_ENV === 'test' ? false : { redact: ['req.headers.authorization'] },
    trustProxy: true,
    bodyLimit: 1_048_576,
  });

  const origins = deps.env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: origins,
    credentials: false,
    // The admin panel uses PATCH/PUT/DELETE; without these the browser preflight blocks them.
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type'],
    maxAge: 600,
  });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  app.decorateRequest('user', undefined);

  app.decorate('requireUser', async (req: FastifyRequest, reply: FastifyReply) => {
    const token = bearerToken(req.headers.authorization);
    if (!token) return reply.code(401).send({ error: 'unauthorized' });
    try {
      req.user = await deps.verifyToken(token);
    } catch {
      return reply.code(401).send({ error: 'unauthorized' });
    }
  });

  app.decorate('requireStaff', async (req: FastifyRequest, reply: FastifyReply) => {
    await app.requireUser(req, reply);
    if (reply.sent) return;
    if (!req.user || !(await deps.repo.hasPermission(req.user.id, 'courses.manage'))) {
      return reply.code(403).send({ error: 'forbidden' });
    }
  });

  app.get('/health', async () => ({ status: 'ok' }));
  app.get('/ready', async (_req, reply) => {
    const db = await deps.checkDatabase().catch(() => false);
    const storage = deps.storage ? await deps.storage.probe().catch(() => false) : false;
    return reply
      .code(db ? 200 : 503)
      .send({ status: db && storage ? 'ready' : db ? 'degraded' : 'down', database: db, storage });
  });

  videoRoutes(app);
  backchannelRoutes(app, deps.backchannel ?? null);
  adminRoutes(app, deps.repo);
  studentRoutes(
    app,
    deps.students ??
      new Proxy({} as StudentsRepo, {
        get: () => () => Promise.reject(new Error('database not configured')),
      }),
    deps.repo,
    deps.env.WEB_ORIGIN,
  );
  fileRoutes(
    app,
    deps.storage ?? null,
    deps.files ?? {
      canManage: (userId) => deps.repo.hasPermission(userId, 'courses.manage'),
      isReferenced: async () => true,
      lessonPdfFor: async () => null,
    },
  );
  return app;
}
