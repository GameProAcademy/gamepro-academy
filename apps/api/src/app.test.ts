import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadEnv } from './env';
import { fakeRepo } from './test-utils';

async function make(opts: { staff?: boolean; db?: boolean } = {}) {
  return buildApp({
    env: loadEnv({ NODE_ENV: 'test', CORS_ORIGINS: 'https://academy.test' }),
    verifyToken: async (t) => {
      if (t === 'good') return { id: '00000000-0000-0000-0000-000000000001' };
      throw new Error('bad');
    },
    repo: fakeRepo({ hasPermission: async () => opts.staff ?? false }),
    checkDatabase: async () => opts.db ?? true,
  });
}

describe('api', () => {
  it('health', async () => {
    const app = await make();
    const res = await app.inject({ url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('readiness reflects database', async () => {
    const app = await make({ db: false });
    const res = await app.inject({ url: '/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ database: false, storage: false });
  });

  const payload = { provider: 'dailymotion', url: 'https://www.dailymotion.com/video/x8abc12' };

  it('rejects anonymous video parse', async () => {
    const app = await make({ staff: true });
    const res = await app.inject({ method: 'POST', url: '/v1/videos/parse', payload });
    expect(res.statusCode).toBe(401);
  });

  it('rejects invalid token', async () => {
    const app = await make({ staff: true });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/videos/parse',
      payload,
      headers: { authorization: 'Bearer nope' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('forbids non-staff (role resolved server-side)', async () => {
    const app = await make({ staff: false });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/videos/parse',
      payload: { ...payload, role: 'admin' },
      headers: { authorization: 'Bearer good' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('parses for staff', async () => {
    const app = await make({ staff: true });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/videos/parse',
      payload,
      headers: { authorization: 'Bearer good' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ provider: 'dailymotion', videoId: 'x8abc12' });
  });

  it('rejects embed html', async () => {
    const app = await make({ staff: true });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/videos/parse',
      payload: { provider: 'dailymotion', url: 'https://x.com/<iframe>' },
      headers: { authorization: 'Bearer good' },
    });
    expect(res.statusCode).toBe(422);
  });

  it.each(['PATCH', 'PUT', 'DELETE'])(
    'CORS preflight allows %s with auth header (regression 2026-12-15)',
    async (method) => {
      const app = await make();
      const res = await app.inject({
        method: 'OPTIONS',
        url: '/v1/admin/courses/x',
        headers: {
          origin: 'https://academy.test',
          'access-control-request-method': method,
          'access-control-request-headers': 'authorization,content-type',
        },
      });
      expect(res.statusCode).toBe(204);
      expect(String(res.headers['access-control-allow-methods'])).toContain(method);
      expect(String(res.headers['access-control-allow-headers']).toLowerCase()).toContain(
        'authorization',
      );
    },
  );

  it('CORS only allows configured origin', async () => {
    const app = await make();
    const ok = await app.inject({ url: '/health', headers: { origin: 'https://academy.test' } });
    const bad = await app.inject({ url: '/health', headers: { origin: 'https://evil.test' } });
    expect(ok.headers['access-control-allow-origin']).toBe('https://academy.test');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
