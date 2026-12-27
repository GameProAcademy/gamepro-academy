import { AwsClient } from 'aws4fetch';
import { randomUUID } from 'node:crypto';

export const UPLOAD_KINDS = {
  cover: { types: ['image/webp', 'image/png', 'image/jpeg', 'image/avif'], max: 5 * 1024 * 1024 },
  'editor-image': {
    types: ['image/webp', 'image/png', 'image/jpeg', 'image/avif'],
    max: 5 * 1024 * 1024,
  },
  pdf: { types: ['application/pdf'], max: 50 * 1024 * 1024 },
  attachment: {
    types: ['application/pdf', 'application/zip', 'image/png', 'image/jpeg'],
    max: 100 * 1024 * 1024,
  },
  /** Rich lesson media (images, narration, videos, captions); served only through signed URLs. */
  media: {
    types: [
      'image/webp',
      'image/png',
      'image/jpeg',
      'image/avif',
      'audio/mpeg',
      'audio/mp4',
      'video/mp4',
      'video/webm',
      'text/vtt',
    ],
    max: 400 * 1024 * 1024,
  },
} as const;
export type UploadKind = keyof typeof UPLOAD_KINDS;

const EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'text/vtt': 'vtt',
};

/** Object keys are generated server-side only: no user-controlled path → no traversal. */
export function newObjectKey(kind: UploadKind, contentType: string, now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${kind}/${y}/${m}/${randomUUID()}.${EXT[contentType] ?? 'bin'}`;
}

export const KEY_PATTERN =
  /^(cover|editor-image|pdf|attachment|media)\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(webp|png|jpg|avif|pdf|zip|mp3|m4a|mp4|webm|vtt|bin)$/;

/** Validates the real file signature (magic bytes), not the declared MIME type. */
export function sniffMime(bytes: Uint8Array): string | null {
  const b = (i: number) => bytes[i] ?? -1;
  const ascii = (from: number, len: number) =>
    String.fromCharCode(...Array.from(bytes.slice(from, from + len)));
  if (ascii(0, 5) === '%PDF-') return 'application/pdf';
  if (b(0) === 0x89 && ascii(1, 3) === 'PNG') return 'image/png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  if (ascii(4, 4) === 'ftyp' && /avi[fs]/.test(ascii(8, 4))) return 'image/avif';
  if (ascii(4, 4) === 'ftyp' && /^M4A /.test(ascii(8, 4))) return 'audio/mp4';
  if (ascii(4, 4) === 'ftyp' && /^(isom|iso[2-6]|mp41|mp42|avc1|dash|M4V )/.test(ascii(8, 4)))
    return 'video/mp4';
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return 'video/webm';
  if (ascii(0, 3) === 'ID3' || (b(0) === 0xff && b(1) >= 0xe0)) return 'audio/mpeg';
  if (
    ascii(0, 6) === 'WEBVTT' ||
    (b(0) === 0xef && b(1) === 0xbb && b(2) === 0xbf && ascii(3, 6) === 'WEBVTT')
  )
    return 'text/vtt';
  if (b(0) === 0x50 && b(1) === 0x4b && b(2) === 0x03 && b(3) === 0x04) return 'application/zip';
  return null;
}

export interface ObjectStorage {
  presignPut(key: string, contentType: string, size: number): Promise<string>;
  presignGet(
    key: string,
    filename?: string,
    disposition?: 'inline' | 'attachment',
    expiresSec?: number,
  ): Promise<string>;
  head(key: string, length: number): Promise<{ bytes: Uint8Array; size: number } | null>;
  remove(key: string): Promise<void>;
  /** Whole object (server-side read). Used to serve public covers from the API origin. */
  get?(key: string): Promise<Uint8Array | null>;
  /** Authenticated request to the bucket; true when credentials and bucket are valid. */
  probe(): Promise<boolean>;
  /** Unsigned GET status (must be 4xx: bucket is private). */
  unsignedStatus(key: string): Promise<number>;
}

export function r2Storage(cfg: {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}): ObjectStorage {
  const client = new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    service: 's3',
    region: 'auto',
  });
  const base = `https://${cfg.accountId}.r2.cloudflarestorage.com/${cfg.bucket}`;
  const url = (key: string) => `${base}/${key.split('/').map(encodeURIComponent).join('/')}`;

  return {
    async presignPut(key, contentType, size) {
      const signed = await client.sign(
        new Request(`${url(key)}?X-Amz-Expires=300`, {
          method: 'PUT',
          headers: { 'content-type': contentType, 'content-length': String(size) },
        }),
        { aws: { signQuery: true, allHeaders: true } },
      );
      return signed.url;
    },
    async presignGet(key, filename, disposition = 'inline', expiresSec = 120) {
      const u = new URL(url(key));
      u.searchParams.set('X-Amz-Expires', String(Math.min(Math.max(expiresSec, 30), 43_200)));
      if (filename) {
        u.searchParams.set(
          'response-content-disposition',
          `${disposition}; filename="${filename.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        );
      }
      const signed = await client.sign(new Request(u, { method: 'GET' }), {
        aws: { signQuery: true },
      });
      return signed.url;
    },
    async head(key, length) {
      const res = await client.fetch(url(key), { headers: { range: `bytes=0-${length - 1}` } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`r2 head ${res.status}`);
      const total = Number(
        res.headers.get('content-range')?.split('/')[1] ?? res.headers.get('content-length'),
      );
      return { bytes: new Uint8Array(await res.arrayBuffer()), size: total };
    },
    async get(key) {
      const res = await client.fetch(url(key));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`r2 get ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    },
    async remove(key) {
      await client.fetch(url(key), { method: 'DELETE' });
    },
    async probe() {
      const res = await client.fetch(url('healthcheck/does-not-exist'), { method: 'HEAD' });
      return res.status === 404 || res.status === 200;
    },
    async unsignedStatus(key) {
      return (await fetch(url(key))).status;
    },
  };
}
