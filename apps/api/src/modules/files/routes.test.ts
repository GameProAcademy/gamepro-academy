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
  opts: {
    staff?: boolean;
    pdfKey?: string | null;
    s?: ObjectStorage | null;
    extra?: Partial<FilesRepo>;
  } = {},
) {
  const files: FilesRepo = {
    ...opts.extra,
    canManage: async () => opts.staff ?? false,
    isReferenced: async (k) => k.includes('aaaaaaaa'),
    lessonPdfFor: async () => (opts.pdfKey === undefined ? null : opts.pdfKey),
  };
  Object.assign(files, opts.extra);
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
    // Second read of the same cover comes from the in-memory cache.
    await app.inject({ url: '/v1/public/covers/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.jpg' });
    expect(
      (s.get as ReturnType<typeof vi.fn>).mock.calls.filter((c) =>
        String(c[0]).includes('0f8fad5b'),
      ),
    ).toHaveLength(1);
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

  it('stores each cover on the course or on the language it belongs to', async () => {
    const base = 'https://hub.gamepro.academy/wp-content/uploads/2026/03';
    const setCoverPath = vi.fn(async () => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') return new Response(null, { status: 200 });
        if (String(url).endsWith('-fr.jpg')) return new Response(null, { status: 404 });
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), { status: 200 });
      }),
    );
    try {
      const app = await make({
        staff: true,
        extra: {
          wpCoverJobs: async () => [
            { id: 'c1', url: `${base}/capa-curso-5-pt.jpg` },
            { id: 'c1', locale: 'en', url: `${base}/capa-curso-5-en.jpg` },
            { id: 'c1', locale: 'fr', url: `${base}/capa-curso-5-fr.jpg` },
          ],
          setCoverPath,
        },
      });
      const res = await app.inject({
        method: 'POST',
        url: '/v1/admin/import/wp-covers',
        headers: auth,
      });
      expect(res.json()).toEqual({
        total: 3,
        imported: 2,
        results: [
          { id: 'c1', ok: true },
          { id: 'c1', locale: 'en', ok: true },
          { id: 'c1', locale: 'fr', ok: false, error: 'http_404' },
        ],
      });
      const key = expect.stringMatching(KEY_PATTERN);
      expect(setCoverPath.mock.calls).toEqual([
        ['c1', key, undefined],
        ['c1', key, 'en'],
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('lesson downloads', () => {
  const LESSON = '0f8fad5b-d9cb-469f-a165-70867728950e';
  const ATT = '1f8fad5b-d9cb-469f-a165-70867728950e';
  const KEY = 'attachment/2026/12/2f8fad5b-d9cb-469f-a165-70867728950e.pdf';
  const att = {
    id: ATT,
    file_name: 'Mapa Mirage.pdf',
    mime_type: 'application/pdf',
    size_bytes: 2048,
  };

  it('requires auth and returns 404 when the user is not enrolled', async () => {
    const app = await make({ extra: { lessonAttachmentsFor: async () => null } });
    const anon = await app.inject({ url: `/v1/lessons/${LESSON}/attachments?locale=pt-BR` });
    expect(anon.statusCode).toBe(401);
    const r = await app.inject({
      url: `/v1/lessons/${LESSON}/attachments?locale=pt-BR`,
      headers: auth,
    });
    expect(r.statusCode).toBe(404);
  });

  it('lists only safe metadata (no storage key) for enrolled students', async () => {
    const app = await make({ extra: { lessonAttachmentsFor: async () => [att] } });
    const r = await app.inject({
      url: `/v1/lessons/${LESSON}/attachments?locale=en`,
      headers: auth,
    });
    expect(r.statusCode).toBe(200);
    expect(r.body).not.toContain('attachment/');
    expect(r.json().attachments[0].file_name).toBe('Mapa Mirage.pdf');
  });

  it('signs a short-lived download URL only when authorised', async () => {
    const s = storage();
    const denied = await make({ s, extra: { attachmentFor: async () => null } });
    expect(
      (await denied.inject({ url: `/v1/attachments/${ATT}/url`, headers: auth })).statusCode,
    ).toBe(404);
    const ok = await make({
      s,
      extra: { attachmentFor: async () => ({ ...att, file_path: KEY }) },
    });
    const r = await ok.inject({ url: `/v1/attachments/${ATT}/url`, headers: auth });
    expect(r.statusCode).toBe(200);
    expect(r.json().expiresIn).toBe(120);
    expect(s.presignGet).toHaveBeenCalledWith(KEY, 'Mapa Mirage.pdf', 'attachment');
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('never signs keys outside attachment/', async () => {
    const app = await make({
      extra: {
        attachmentFor: async () => ({
          ...att,
          file_path: 'cover/2026/12/2f8fad5b-d9cb-469f-a165-70867728950e.jpg',
        }),
      },
    });
    expect(
      (await app.inject({ url: `/v1/attachments/${ATT}/url`, headers: auth })).statusCode,
    ).toBe(404);
  });

  it('admin add: staff only, type and size from stored bytes', async () => {
    const add = vi.fn(async (row: { mime_type: string; size_bytes: number }) => ({
      ...att,
      mime_type: row.mime_type,
      size_bytes: row.size_bytes,
    }));
    const student = await make({ extra: { adminAddAttachment: add as never } });
    const payload = { key: KEY, file_name: 'Mapa Mirage.pdf' };
    expect(
      (
        await student.inject({
          method: 'POST',
          url: `/v1/admin/lessons/${LESSON}/attachments`,
          headers: auth,
          payload,
        })
      ).statusCode,
    ).toBe(403);
    const staff = await make({ staff: true, extra: { adminAddAttachment: add as never } });
    const r = await staff.inject({
      method: 'POST',
      url: `/v1/admin/lessons/${LESSON}/attachments`,
      headers: auth,
      payload,
    });
    expect(r.statusCode).toBe(201);
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ mime_type: 'application/pdf', size_bytes: 100, locale: null }),
    );
    const bad = await staff.inject({
      method: 'POST',
      url: `/v1/admin/lessons/${LESSON}/attachments`,
      headers: auth,
      payload: { key: KEY, file_name: '../../etc/passwd' },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('admin add rejects files whose bytes are not an allowed type', async () => {
    const s = storage(enc('<html>'), 10);
    const app = await make({ staff: true, s, extra: { adminAddAttachment: vi.fn() as never } });
    const r = await app.inject({
      method: 'POST',
      url: `/v1/admin/lessons/${LESSON}/attachments`,
      headers: auth,
      payload: { key: KEY, file_name: 'x.pdf' },
    });
    expect(r.statusCode).toBe(422);
  });

  it('admin delete removes the object when no longer referenced', async () => {
    const s = storage();
    const app = await make({
      staff: true,
      s,
      extra: { adminRemoveAttachment: async () => KEY },
    });
    const r = await app.inject({
      method: 'DELETE',
      url: `/v1/admin/attachments/${ATT}`,
      headers: auth,
    });
    expect(r.statusCode).toBe(204);
    expect(s.remove).toHaveBeenCalledWith(KEY);
  });
});

describe('lesson media (rich blocks)', () => {
  const auth = { authorization: 'Bearer good' };
  const key = 'media/2026/12/11111111-2222-3333-4444-555555555555.mp4';
  const content = { v: 1, blocks: [{ type: 'video', src: key, title: 'Aula' }] };
  const lesson = '9b0a1f7e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';

  it('signs only the keys of a lesson the student may see', async () => {
    const s = storage();
    const app = await make({ s, extra: { lessonContentFor: async () => content } });
    const r = await app.inject({
      method: 'GET',
      url: `/v1/lessons/${lesson}/media?locale=pt-BR`,
      headers: auth,
    });
    expect(r.statusCode).toBe(200);
    expect(Object.keys(r.json().urls)).toEqual([key]);
    expect(s.presignGet).toHaveBeenCalledWith(key, undefined, 'inline', 21600);
  });

  it('404 when locked, unpublished or not allowed (repo returns null)', async () => {
    const app = await make({ extra: { lessonContentFor: async () => null } });
    const r = await app.inject({
      method: 'GET',
      url: `/v1/lessons/${lesson}/media?locale=pt-BR`,
      headers: auth,
    });
    expect(r.statusCode).toBe(404);
  });

  it('requires sign-in', async () => {
    const app = await make({ extra: { lessonContentFor: async () => content } });
    const r = await app.inject({ method: 'GET', url: `/v1/lessons/${lesson}/media?locale=pt-BR` });
    expect(r.statusCode).toBe(401);
  });

  it('ingest refuses missing or wrong token and unknown file types', async () => {
    const app = await make({
      extra: { ingestTokenValid: async (sha) => sha.length === 64 && false },
    });
    const body = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    const noToken = await app.inject({
      method: 'PUT',
      url: '/v1/admin/media',
      headers: { 'content-type': 'application/octet-stream' },
      payload: body,
    });
    expect(noToken.statusCode).toBe(401);
    const bad = await app.inject({
      method: 'PUT',
      url: '/v1/admin/media',
      headers: { 'content-type': 'application/octet-stream', 'x-ingest-token': 'x'.repeat(40) },
      payload: body,
    });
    expect(bad.statusCode).toBe(401);
    const ok = await make({ extra: { ingestTokenValid: async () => true } });
    const html = await ok.inject({
      method: 'PUT',
      url: '/v1/admin/media',
      headers: { 'content-type': 'application/octet-stream', 'x-ingest-token': 'x'.repeat(40) },
      payload: Buffer.from('<html><script>alert(1)</script>'),
    });
    expect(html.statusCode).toBe(415);
    // kind=cover only accepts cover image types: a video is refused even with a valid token.
    const videoAsCover = await ok.inject({
      method: 'PUT',
      url: '/v1/admin/media?kind=cover',
      headers: { 'content-type': 'application/octet-stream', 'x-ingest-token': 'x'.repeat(40) },
      payload: body,
    });
    expect(videoAsCover.statusCode).toBe(415);
  });

  it('course import: token required, schema enforced, insert-only', async () => {
    const doc = {
      course: {
        slug: 'curso-teste',
        level: 'beginner',
        cover_path: null,
        certificate_enabled: true,
        featured: false,
        position: 0,
        category_ids: [],
        translations: [{ locale: 'pt-BR', title: 'Curso', description: '' }],
      },
      modules: [
        {
          release_after_days: 7,
          translations: [{ locale: 'pt-BR', title: 'M1' }],
          lessons: [
            {
              duration_seconds: 60,
              translations: [
                {
                  locale: 'pt-BR',
                  title: 'Aula',
                  description: null,
                  transcript: null,
                  content: { v: 1, blocks: [{ type: 'text', md: 'Oi' }] },
                },
              ],
            },
          ],
        },
      ],
    };
    const headers = { 'content-type': 'application/json', 'x-ingest-token': 'x'.repeat(40) };
    const noTok = await make({ extra: { importCourse: async () => 'id' } });
    const r401 = await noTok.inject({
      method: 'PUT',
      url: '/v1/admin/import/course',
      payload: doc,
    });
    expect(r401.statusCode).toBe(401);
    let saved: unknown = null;
    const app = await make({
      extra: {
        ingestTokenValid: async () => true,
        importCourse: async (d) => {
          saved = d;
          if (d.course.slug === 'existe') throw Object.assign(new Error('dup'), { code: '23505' });
          return '11111111-1111-4111-8111-111111111111';
        },
      },
    });
    const bad = await app.inject({
      method: 'PUT',
      url: '/v1/admin/import/course',
      headers,
      payload: JSON.parse(
        JSON.stringify(doc).replace('{"type":"text","md":"Oi"}', '{"type":"script"}'),
      ) as unknown as Record<string, unknown>,
    });
    expect(bad.statusCode).toBe(400);
    expect(saved).toBeNull();
    const ok = await app.inject({
      method: 'PUT',
      url: '/v1/admin/import/course',
      headers,
      payload: doc,
    });
    expect(ok.statusCode).toBe(201);
    expect(saved).not.toBeNull();
    const dup = await app.inject({
      method: 'PUT',
      url: '/v1/admin/import/course',
      headers,
      payload: { ...doc, course: { ...doc.course, slug: 'existe' } },
    });
    expect(dup.statusCode).toBe(409);
  });

  it('sniffs media signatures (mp4, mp3, webm, vtt) without confusing images', () => {
    const mp4 = Uint8Array.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(sniffMime(mp4)).toBe('video/mp4');
    expect(sniffMime(enc('ID3\u0004\u0000'))).toBe('audio/mpeg');
    expect(sniffMime(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]))).toBe('video/webm');
    expect(sniffMime(enc('WEBVTT\n\n'))).toBe('text/vtt');
    expect(sniffMime(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMime(Uint8Array.from([0xff]))).toBeNull();
    expect(KEY_PATTERN.test(key)).toBe(true);
  });
});
