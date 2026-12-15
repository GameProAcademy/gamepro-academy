import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app';
import { loadEnv } from '../../env';
import { fakeRepo } from '../../test-utils';
import type { FilesRepo } from './routes';
import { KEY_PATTERN, newObjectKey, sniffMime, type ObjectStorage } from './storage';

const enc = (s: string) => new TextEncoder().encode(s);

function storage(
  bytes = enc('%PDF-1.7 xxxx'),
  size = 100,
): ObjectStorage & Record<string, ReturnType<typeof vi.fn>> {
  return {
    presignPut: vi.fn(async (k: string) => `https://r2.test/${k}?sig`),
    presignGet: vi.fn(async (k: string) => `https://r2.test/${k}?get`),
    head: vi.fn(async () => ({ bytes, size })),
    remove: vi.fn(async () => undefined),
    probe: vi.fn(async () => true),
    unsignedStatus: vi.fn(async () => 403),
  };
}

async function make(
  opts: { staff?: boolean; pdfKey?: string | null; s?: ObjectStorage | null } = {},
) {
  const files: FilesRepo = {
    canManage: async () => opts.staff ?? false,
    isReferenced: async (k) => k.includes('aaaaaaaa'),
    lessonPdfFor: async () => (opts.pdfKey === undefined ? null : opts.pdfKey),
  };
  return buildApp({
    env: loadEnv({ NODE_ENV: 'test' }),
    verifyToken: async (t) => {
      if (t === 'good') return { id: 'u1' };
      throw new Error('bad');
    },
    repo: fakeRepo(),
    storage: opts.s === undefined ? storage() : opts.s,
    files,
    checkDatabase: async () => true,
  });
}
const auth = { authorization: 'Bearer good' };

describe('storage helpers', () => {
  it('keys are server-generated and match the strict pattern', () => {
    const k = newObjectKey('pdf', 'application/pdf');
    expect(k).toMatch(KEY_PATTERN);
    expect(KEY_PATTERN.test('pdf/2026/12/../../secret.pdf')).toBe(false);
  });
  it('sniffs real signatures', () => {
    expect(sniffMime(enc('%PDF-1.4'))).toBe('application/pdf');
    expect(sniffMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(sniffMime(enc('<svg onload=alert(1)>'))).toBeNull();
  });
});

describe('uploads', () => {
  it('403 for non-staff, 401 anonymous', async () => {
    const app = await make();
    expect(
      (await app.inject({ method: 'POST', url: '/v1/admin/uploads', payload: {} })).statusCode,
    ).toBe(401);
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/uploads',
      headers: auth,
      payload: { kind: 'pdf', contentType: 'application/pdf', size: 10 },
    });
    expect(r.statusCode).toBe(403);
  });
  it('rejects wrong type and oversize', async () => {
    const app = await make({ staff: true });
    const t = await app.inject({
      method: 'POST',
      url: '/v1/admin/uploads',
      headers: auth,
      payload: { kind: 'pdf', contentType: 'text/html', size: 10 },
    });
    expect(t.statusCode).toBe(415);
    const s = await app.inject({
      method: 'POST',
      url: '/v1/admin/uploads',
      headers: auth,
      payload: { kind: 'cover', contentType: 'image/png', size: 50 * 1024 * 1024 },
    });
    expect(s.statusCode).toBe(413);
  });
  it('returns presigned PUT with server key', async () => {
    const app = await make({ staff: true });
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/uploads',
      headers: auth,
      payload: { kind: 'pdf', contentType: 'application/pdf', size: 1000 },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().key).toMatch(KEY_PATTERN);
  });
  it('confirm deletes objects whose bytes do not match (disguised upload)', async () => {
    const s = storage(enc('<html><script>'), 50);
    const app = await make({ staff: true, s });
    const key = newObjectKey('pdf', 'application/pdf');
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/uploads/confirm',
      headers: auth,
      payload: { key, kind: 'pdf' },
    });
    expect(r.statusCode).toBe(422);
    expect(s.remove).toHaveBeenCalledWith(key);
  });
  it('confirm rejects kind/key mismatch and traversal', async () => {
    const app = await make({ staff: true });
    const key = newObjectKey('cover', 'image/png');
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/admin/uploads/confirm',
          headers: auth,
          payload: { key, kind: 'pdf' },
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/admin/uploads/confirm',
          headers: auth,
          payload: { key: '../x.pdf', kind: 'pdf' },
        })
      ).statusCode,
    ).toBe(400);
  });
  it('503 when storage is not configured', async () => {
    const app = await make({ staff: true, s: null });
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/uploads',
      headers: auth,
      payload: { kind: 'pdf', contentType: 'application/pdf', size: 10 },
    });
    expect(r.statusCode).toBe(503);
  });
});

describe('storage selftest', () => {
  it('forbidden without settings.manage', async () => {
    const app = await make({ staff: true });
    const r = await app.inject({
      method: 'POST',
      url: '/v1/admin/storage/selftest',
      headers: auth,
    });
    expect(r.statusCode).toBe(403);
  });
});

describe('controlled deletion and covers', () => {
  it('refuses to delete referenced objects and non-staff', async () => {
    const used = 'pdf/2026/12/aaaaaaaa-d9cb-469f-a165-70867728950e.pdf';
    const free = 'pdf/2026/12/bbbbbbbb-d9cb-469f-a165-70867728950e.pdf';
    const s = storage();
    const staff = await make({ staff: true, s });
    expect(
      (
        await staff.inject({
          method: 'DELETE',
          url: '/v1/admin/uploads',
          headers: auth,
          payload: { key: used },
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await staff.inject({
          method: 'DELETE',
          url: '/v1/admin/uploads',
          headers: auth,
          payload: { key: free },
        })
      ).statusCode,
    ).toBe(200);
    expect(s.remove).toHaveBeenCalledWith(free);
    const student = await make();
    expect(
      (
        await student.inject({
          method: 'DELETE',
          url: '/v1/admin/uploads',
          headers: auth,
          payload: { key: free },
        })
      ).statusCode,
    ).toBe(403);
  });
  it('covers are streamed from the API when storage supports reads (images only, long cache)', async () => {
    const s = storage();
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2]);
    s.get = vi.fn(async (k: string) => (k.includes('0f8fad5b') ? jpg : enc('<html>')));
    const app = await make({ s });
    const ok = await app.inject({
      url: '/v1/public/covers/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.jpg',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers['content-type']).toBe('image/jpeg');
    expect(ok.headers['cache-control']).toContain('immutable');
    const html = await app.inject({
      url: '/v1/public/covers/2026/12/1f8fad5b-d9cb-469f-a165-70867728950e.jpg',
    });
    expect(html.statusCode).toBe(404);
  });
  it('cover redirect only for cover/ keys', async () => {
    const app = await make();
    const ok = await app.inject({
      url: '/v1/public/covers/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.webp',
    });
    expect(ok.statusCode).toBe(302);
    const bad = await app.inject({
      url: '/v1/public/covers/../pdf/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.pdf',
    });
    expect(bad.statusCode).toBe(404);
  });
});

describe('private PDF delivery', () => {
  const lesson = '11111111-1111-4111-8111-111111111111';
  it('404 when not enrolled / not published (no existence leak)', async () => {
    const app = await make({ pdfKey: null });
    const r = await app.inject({ url: `/v1/lessons/${lesson}/pdf?locale=pt-BR`, headers: auth });
    expect(r.statusCode).toBe(404);
  });
  it('signed short-lived URL for enrolled user', async () => {
    const key = newObjectKey('pdf', 'application/pdf');
    const app = await make({ pdfKey: key });
    const r = await app.inject({ url: `/v1/lessons/${lesson}/pdf?locale=fr`, headers: auth });
    expect(r.statusCode).toBe(200);
    expect(r.json().expiresIn).toBe(120);
  });
  it('rejects invalid locale and anonymous', async () => {
    const app = await make({ pdfKey: 'x' });
    expect(
      (await app.inject({ url: `/v1/lessons/${lesson}/pdf?locale=de`, headers: auth })).statusCode,
    ).toBe(400);
    expect((await app.inject({ url: `/v1/lessons/${lesson}/pdf?locale=fr` })).statusCode).toBe(401);
  });
});

describe('WordPress cover import (migration helper)', () => {
  it('only accepts https images under hub.gamepro.academy/wp-content/uploads', async () => {
    const { isAllowedWpCoverUrl } = await import('./routes');
    expect(
      isAllowedWpCoverUrl(
        'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-1.jpg',
      ),
    ).toBe(true);
    for (const bad of [
      'http://hub.gamepro.academy/wp-content/uploads/a.jpg',
      'https://hub.gamepro.academy.evil.com/wp-content/uploads/a.jpg',
      'https://hub.gamepro.academy/wp-admin/a.jpg',
      'https://hub.gamepro.academy/wp-content/uploads/../../wp-config.php',
      'https://hub.gamepro.academy:8443/wp-content/uploads/a.jpg',
      'https://user:pw@hub.gamepro.academy/wp-content/uploads/a.jpg',
      'https://hub.gamepro.academy/wp-content/uploads/a.svg',
      'https://169.254.169.254/wp-content/uploads/a.jpg',
    ]) {
      expect(isAllowedWpCoverUrl(bad), bad).toBe(false);
    }
  });

  it('rejects redirects, non-images and oversize bodies before storing anything', async () => {
    const { fetchWpCover } = await import('./routes');
    const url = 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa.jpg';
    const redirect = (async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'http://10.0.0.1/' },
      })) as unknown as typeof fetch;
    expect(await fetchWpCover(url, redirect)).toEqual({ error: 'http_302' });
    const html = (async () =>
      new Response('<html>nope</html>', { status: 200 })) as unknown as typeof fetch;
    expect(await fetchWpCover(url, html)).toEqual({ error: 'not_an_image' });
    const big = (async () =>
      new Response(new Uint8Array(10), {
        status: 200,
        headers: { 'content-length': String(50 * 1024 * 1024) },
      })) as unknown as typeof fetch;
    expect(await fetchWpCover(url, big)).toEqual({ error: 'too_large' });
    const jpg = (async () =>
      new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), {
        status: 200,
      })) as unknown as typeof fetch;
    const ok = await fetchWpCover(url, jpg);
    expect('contentType' in ok && ok.contentType).toBe('image/jpeg');
  });
});
