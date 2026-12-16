import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app';
import { loadEnv } from '../../env';
import { fakeRepo } from '../../test-utils';
import type { AdminRepo } from '../admin/repo';
import type { StudentRow, StudentsRepo } from './repo';
import { csvCell } from './routes';

const ME = '00000000-0000-4000-8000-000000000001';
const STUDENT = '55555555-5555-4555-8555-555555555555';
const COURSE = '66666666-6666-4666-8666-666666666666';
const auth = { authorization: 'Bearer good' };

function fakeStudents(o: Partial<StudentsRepo> = {}): StudentsRepo {
  return {
    list: vi.fn(async () => ({ students: [], total: 0 })),
    stats: vi.fn(async () => ({ total: 0 })),
    detail: vi.fn(async () => null),
    emailOf: vi.fn(async () => 'aluno@example.com'),
    create: vi.fn(async () => ({ id: STUDENT })),
    update: vi.fn(async () => true),
    setStatus: vi.fn(async () => undefined),
    sendAccessEmail: vi.fn(async () => undefined),
    enroll: vi.fn(async () => undefined),
    revokeEnrollment: vi.fn(async () => true),
    resetProgress: vi.fn(async () => 3),
    recordSignup: vi.fn(async () => undefined),
    ...o,
  };
}

async function make(students: StudentsRepo, repo: AdminRepo = fakeRepo()) {
  return buildApp({
    env: loadEnv({ NODE_ENV: 'test', WEB_ORIGIN: 'https://academy.test' }),
    verifyToken: async (t) => {
      if (t === 'good') return { id: ME };
      throw new Error('bad');
    },
    repo,
    students,
    checkDatabase: async () => true,
  });
}
const admin = () => fakeRepo({ hasPermission: vi.fn(async (_u, p) => p === 'users.manage') });

describe('admin students — authorization', () => {
  it('needs a session and users.manage (courses.manage is not enough)', async () => {
    const repo = fakeRepo({ hasPermission: vi.fn(async (_u, p) => p === 'courses.manage') });
    const app = await make(fakeStudents(), repo);
    expect((await app.inject({ url: '/v1/admin/students' })).statusCode).toBe(401);
    for (const [method, url] of [
      ['GET', '/v1/admin/students'],
      ['GET', '/v1/admin/students/stats'],
      ['GET', '/v1/admin/students/export.csv'],
      ['GET', `/v1/admin/students/${STUDENT}`],
      ['POST', '/v1/admin/students'],
      ['PATCH', `/v1/admin/students/${STUDENT}`],
      ['POST', `/v1/admin/students/${STUDENT}/status`],
      ['POST', `/v1/admin/students/${STUDENT}/access-email`],
      ['PUT', `/v1/admin/students/${STUDENT}/enrollments/${COURSE}`],
      ['DELETE', `/v1/admin/students/${STUDENT}/enrollments/${COURSE}`],
      ['DELETE', `/v1/admin/students/${STUDENT}/progress/${COURSE}`],
    ] as const) {
      expect((await app.inject({ method, url, headers: auth, payload: {} })).statusCode).toBe(403);
    }
  });
});

describe('admin students — list, detail, export', () => {
  it('validates and forwards list filters', async () => {
    const students = fakeStudents();
    const app = await make(students, admin());
    const ok = await app.inject({
      url: '/v1/admin/students?q=ana&status=inactive&sort=login_desc&page=2&per_page=20',
      headers: auth,
    });
    expect(ok.statusCode).toBe(200);
    expect(students.list).toHaveBeenCalledWith({
      q: 'ana',
      status: 'inactive',
      sort: 'login_desc',
      page: 2,
      per_page: 20,
    });
    const bad = await app.inject({ url: '/v1/admin/students?sort=drop', headers: auth });
    expect(bad.statusCode).toBe(400);
  });

  it('404 for an unknown student', async () => {
    const app = await make(fakeStudents(), admin());
    const r = await app.inject({ url: `/v1/admin/students/${STUDENT}`, headers: auth });
    expect(r.statusCode).toBe(404);
  });

  it('exports CSV with a BOM, escaped cells and an audit entry', async () => {
    const row: StudentRow = {
      id: STUDENT,
      email: 'a@b.c',
      display_name: '=HYPERLINK("x")',
      preferred_locale: 'pt-BR',
      created_at: '2026-12-01T00:00:00Z',
      email_confirmed_at: null,
      last_login_at: null,
      last_login_ip: '203.0.113.5',
      signup_ip: null,
      login_count: 2,
      status: 'inactive',
      roles: ['student'],
      courses: 1,
      completed_courses: 0,
      avg_percent: 40,
      last_activity_at: null,
    };
    const repo = admin();
    const app = await make(
      fakeStudents({ list: vi.fn(async () => ({ students: [row], total: 1 })) }),
      repo,
    );
    const r = await app.inject({ url: '/v1/admin/students/export.csv', headers: auth });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.body.startsWith('\uFEFF"nome"')).toBe(true);
    expect(r.body).toContain(`"'=HYPERLINK(""x"")"`);
    expect(r.body).toContain('"inativo"');
    expect(repo.audit).toHaveBeenCalledWith(ME, 'export', 'students', 'csv', { rows: 1 });
  });

  it('csvCell neutralises formulas', () => {
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell(null)).toBe('""');
    expect(csvCell('ok')).toBe('"ok"');
  });
});

describe('admin students — actions', () => {
  it('creates a student, enrolls courses and sends the access e-mail', async () => {
    const students = fakeStudents();
    const repo = admin();
    const app = await make(students, repo);
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/students',
      headers: auth,
      payload: { email: 'Novo@Example.com ', display_name: 'Novo', course_ids: [COURSE, COURSE] },
    });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toEqual({ id: STUDENT, access_email_sent: true });
    expect(students.create).toHaveBeenCalledWith({
      email: 'novo@example.com',
      display_name: 'Novo',
      locale: 'pt-BR',
      created_by: ME,
    });
    expect(students.enroll).toHaveBeenCalledTimes(1);
    expect(students.sendAccessEmail).toHaveBeenCalledWith(
      'novo@example.com',
      'https://academy.test/reset-password',
    );
    expect(repo.audit).toHaveBeenCalled();
  });

  it('409 when the e-mail already exists; 400 on invalid e-mail', async () => {
    const app = await make(fakeStudents({ create: vi.fn(async () => 'exists' as const) }), admin());
    const dup = await app.inject({
      method: 'POST',
      url: '/v1/admin/students',
      headers: auth,
      payload: { email: 'a@b.co', display_name: 'A' },
    });
    expect(dup.statusCode).toBe(409);
    const bad = await app.inject({
      method: 'POST',
      url: '/v1/admin/students',
      headers: auth,
      payload: { email: 'nope', display_name: 'A' },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('deactivates a student but never the acting admin', async () => {
    const students = fakeStudents();
    const app = await make(students, admin());
    const ok = await app.inject({
      method: 'POST',
      url: `/v1/admin/students/${STUDENT}/status`,
      headers: auth,
      payload: { status: 'inactive', reason: 'Chargeback' },
    });
    expect(ok.statusCode).toBe(200);
    expect(students.setStatus).toHaveBeenCalledWith(STUDENT, 'inactive', 'Chargeback', ME);
    const self = await app.inject({
      method: 'POST',
      url: `/v1/admin/students/${ME}/status`,
      headers: auth,
      payload: { status: 'inactive' },
    });
    expect(self.statusCode).toBe(422);
  });

  it('enrolls, revokes and resets progress', async () => {
    const students = fakeStudents();
    const app = await make(students, admin());
    const base = `/v1/admin/students/${STUDENT}`;
    expect(
      (await app.inject({ method: 'PUT', url: `${base}/enrollments/${COURSE}`, headers: auth }))
        .statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: 'DELETE', url: `${base}/enrollments/${COURSE}`, headers: auth }))
        .statusCode,
    ).toBe(200);
    const reset = await app.inject({
      method: 'DELETE',
      url: `${base}/progress/${COURSE}`,
      headers: auth,
    });
    expect(reset.json()).toEqual({ ok: true, cleared: 3 });
  });

  it('updates name, language and note; rejects an empty patch', async () => {
    const students = fakeStudents();
    const app = await make(students, admin());
    const ok = await app.inject({
      method: 'PATCH',
      url: `/v1/admin/students/${STUDENT}`,
      headers: auth,
      payload: { display_name: 'Ana', locale: 'es', note: 'VIP' },
    });
    expect(ok.statusCode).toBe(200);
    const empty = await app.inject({
      method: 'PATCH',
      url: `/v1/admin/students/${STUDENT}`,
      headers: auth,
      payload: {},
    });
    expect(empty.statusCode).toBe(400);
  });
});

describe('public sign-up event', () => {
  it('records the edge IP (X-Real-IP), not a client-supplied X-Forwarded-For', async () => {
    const students = fakeStudents();
    const app = await make(students);
    const r = await app.inject({
      method: 'POST',
      url: '/v1/public/signup-event',
      headers: {
        'x-real-ip': '198.51.100.7',
        'x-forwarded-for': '203.0.113.99',
        'user-agent': 'Test UA',
      },
      payload: { email: 'Aluno@Example.com' },
    });
    expect(r.statusCode).toBe(204);
    expect(students.recordSignup).toHaveBeenCalledWith(
      'aluno@example.com',
      '198.51.100.7',
      'Test UA',
    );
  });

  it('answers 204 for invalid input without recording', async () => {
    const students = fakeStudents();
    const app = await make(students);
    const r = await app.inject({
      method: 'POST',
      url: '/v1/public/signup-event',
      payload: { email: 'x' },
    });
    expect(r.statusCode).toBe(204);
    expect(students.recordSignup).not.toHaveBeenCalled();
  });
});
