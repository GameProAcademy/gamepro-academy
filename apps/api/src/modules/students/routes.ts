import { isIP } from 'node:net';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  signupEventInput,
  studentCreateInput,
  studentListQuery,
  studentPatch,
  studentStatusInput,
} from '@gamepro/shared';
import type { AdminRepo } from '../admin/repo';
import { HttpError, parse } from '../admin/routes';
import type { StudentRow, StudentsRepo } from './repo';

const idParam = z.object({ id: z.string().uuid() });
const courseParam = z.object({ id: z.string().uuid(), courseId: z.string().uuid() });

/**
 * Client IP as seen by Railway's edge. Railway sets X-Real-IP itself (docs: "Specs & Limits"),
 * so it is not client-controlled, unlike the left-most X-Forwarded-For entry.
 */
export function clientIp(req: FastifyRequest): string | null {
  const real = req.headers['x-real-ip'];
  const value = (Array.isArray(real) ? real[0] : real)?.trim();
  if (value && isIP(value)) return value;
  return isIP(req.ip) ? req.ip : null;
}

/** CSV cell: quoted, and neutralised when it could be read as a spreadsheet formula. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const CSV_COLUMNS: [string, (r: StudentRow) => unknown][] = [
  ['nome', (r) => r.display_name],
  ['email', (r) => r.email],
  ['status', (r) => (r.status === 'inactive' ? 'inativo' : 'ativo')],
  ['papeis', (r) => r.roles.join(' ')],
  ['cadastro', (r) => r.created_at],
  ['email_confirmado', (r) => r.email_confirmed_at],
  ['ultimo_login', (r) => r.last_login_at],
  ['ip_ultimo_login', (r) => r.last_login_ip],
  ['ip_cadastro', (r) => r.signup_ip],
  ['logins', (r) => r.login_count],
  ['cursos', (r) => r.courses],
  ['cursos_concluidos', (r) => r.completed_courses],
  ['progresso_medio', (r) => r.avg_percent],
  ['ultima_atividade', (r) => r.last_activity_at],
];

export function studentRoutes(
  app: FastifyInstance,
  students: StudentsRepo,
  repo: AdminRepo,
  webOrigin: string,
): void {
  const canManageUsers = async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await app.requireUser(req, reply);
    if (reply.sent) return;
    if (!req.user || !(await repo.hasPermission(req.user.id, 'users.manage'))) {
      return reply.code(403).send({ error: 'forbidden' });
    }
  };
  const users = { preHandler: canManageUsers };
  const actor = (req: FastifyRequest) => req.user?.id ?? 'unknown';

  // --------------------------------------------------------------- public: sign-up IP
  // Called by the sign-up page right after Supabase accepts the sign-up. Always 204 (never
  // reveals whether the e-mail exists); the database only accepts it for accounts created in
  // the last 15 minutes and only once.
  app.post(
    '/v1/public/signup-event',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const r = signupEventInput.safeParse(req.body);
      if (r.success) {
        const ua = req.headers['user-agent'];
        await students
          .recordSignup(
            r.data.email,
            clientIp(req),
            typeof ua === 'string' ? ua.slice(0, 500) : null,
          )
          .catch((err: unknown) => app.log.warn({ err }, 'signup event not recorded'));
      }
      return reply.code(204).send();
    },
  );

  // --------------------------------------------------------------- admin
  app.get('/v1/admin/students', users, async (req) => {
    const q = parse(studentListQuery, req.query);
    const { students: list, total } = await students.list(q);
    return { students: list, total, page: q.page, per_page: q.per_page };
  });

  app.get('/v1/admin/students/stats', users, async () => ({ stats: await students.stats() }));

  app.get('/v1/admin/students/export.csv', users, async (req, reply) => {
    const base = parse(studentListQuery, { ...(req.query as object), page: 1, per_page: 200 });
    const rows: StudentRow[] = [];
    for (let page = 1; page <= 50; page++) {
      const { students: chunk } = await students.list({ ...base, page });
      rows.push(...chunk);
      if (chunk.length < base.per_page) break;
    }
    await repo.audit(actor(req), 'export', 'students', 'csv', { rows: rows.length });
    const csv = [
      CSV_COLUMNS.map(([h]) => csvCell(h)).join(','),
      ...rows.map((r) => CSV_COLUMNS.map(([, get]) => csvCell(get(r))).join(',')),
    ].join('\r\n');
    const day = new Date().toISOString().slice(0, 10);
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="alunos-${day}.csv"`)
      .header('cache-control', 'no-store')
      .send(`\uFEFF${csv}`);
  });

  app.get('/v1/admin/students/:id', users, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const student = await students.detail(id);
    return student ? { student } : reply.code(404).send({ error: 'not_found' });
  });

  app.post('/v1/admin/students', users, async (req, reply) => {
    const body = parse(studentCreateInput, req.body);
    const created = await students.create({
      email: body.email,
      display_name: body.display_name,
      locale: body.locale,
      created_by: actor(req),
      ...(body.note ? { note: body.note } : {}),
    });
    if (created === 'exists') return reply.code(409).send({ error: 'email_exists' });
    for (const courseId of new Set(body.course_ids)) await students.enroll(created.id, courseId);
    let emailSent = false;
    if (body.send_access_email) {
      emailSent = await students
        .sendAccessEmail(body.email, `${webOrigin}/reset-password`)
        .then(() => true)
        .catch((err: unknown) => {
          app.log.warn({ err }, 'access e-mail not sent');
          return false;
        });
    }
    await repo.audit(actor(req), 'create', 'student', created.id, {
      courses: body.course_ids.length,
      access_email: emailSent,
    });
    return reply.code(201).send({ id: created.id, access_email_sent: emailSent });
  });

  app.patch('/v1/admin/students/:id', users, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(studentPatch, req.body);
    if (!(await students.update(id, body))) return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'update', 'student', id, { fields: Object.keys(body) });
    return { ok: true };
  });

  app.post('/v1/admin/students/:id/status', users, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(studentStatusInput, req.body);
    if (body.status === 'inactive' && id === actor(req)) {
      throw new HttpError(422, 'cannot_deactivate_self');
    }
    if (!(await students.emailOf(id))) return reply.code(404).send({ error: 'not_found' });
    await students.setStatus(id, body.status, body.reason ?? null, actor(req));
    await repo.audit(
      actor(req),
      body.status === 'inactive' ? 'deactivate' : 'reactivate',
      'student',
      id,
      {
        reason: body.reason ?? null,
      },
    );
    return { ok: true };
  });

  app.post(
    '/v1/admin/students/:id/access-email',
    { ...users, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const { id } = parse(idParam, req.params);
      const email = await students.emailOf(id);
      if (!email) return reply.code(404).send({ error: 'not_found' });
      await students.sendAccessEmail(email, `${webOrigin}/reset-password`);
      await repo.audit(actor(req), 'access_email', 'student', id);
      return { ok: true };
    },
  );

  app.put('/v1/admin/students/:id/enrollments/:courseId', users, async (req) => {
    const { id, courseId } = parse(courseParam, req.params);
    await students.enroll(id, courseId);
    await repo.audit(actor(req), 'enroll', 'student', id, { course_id: courseId });
    return { ok: true };
  });

  app.delete('/v1/admin/students/:id/enrollments/:courseId', users, async (req, reply) => {
    const { id, courseId } = parse(courseParam, req.params);
    if (!(await students.revokeEnrollment(id, courseId)))
      return reply.code(404).send({ error: 'not_found' });
    await repo.audit(actor(req), 'revoke_enrollment', 'student', id, { course_id: courseId });
    return { ok: true };
  });

  app.delete('/v1/admin/students/:id/progress/:courseId', users, async (req) => {
    const { id, courseId } = parse(courseParam, req.params);
    const cleared = await students.resetProgress(id, courseId);
    await repo.audit(actor(req), 'reset_progress', 'student', id, { course_id: courseId, cleared });
    return { ok: true, cleared };
  });
}
