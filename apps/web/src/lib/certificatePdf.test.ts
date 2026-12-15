import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildCertificatePdf } from './certificatePdf';

const root = resolve(__dirname, '../..');

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    const path = url.startsWith('https://academy.test/')
      ? resolve(root, 'public', url.replace('https://academy.test/', ''))
      : resolve(root, url.replace(/^\//, '').replace(/\?.*$/, ''));
    const buf = readFileSync(path);
    return new Response(buf);
  });
});
afterAll(() => vi.unstubAllGlobals());

const labels = {
  title: 'Certificado de conclusão',
  awardedTo: 'Certificamos que',
  completed: 'concluiu com êxito o curso',
  issued: 'Emitido em',
  verify: 'Verifique a autenticidade em',
};

describe('certificate PDF', () => {
  it.each([
    ['latin', 'João Conceição'],
    ['latin-ext', 'Łukasz Żółć'],
    ['cyrillic', 'Иван Петров'],
  ])('builds a one-page A4 landscape PDF with metadata (%s name)', async (_k, name) => {
    const bytes = await buildCertificatePdf({
      code: 'a1b2c3d4e5f6a7b8c9',
      studentName: name,
      courseTitle: 'Fundamentos de mira e movimentação no Counter-Strike 2 para iniciantes',
      issuedAt: '2026-12-15T10:00:00Z',
      origin: 'https://academy.test',
      locale: 'pt-BR',
      labels,
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const page = doc.getPage(0);
    expect([Math.round(page.getWidth()), Math.round(page.getHeight())]).toEqual([842, 595]);
    expect(doc.getAuthor()).toBe('GamePro Academy');
    expect(doc.getSubject()).toContain('a1b2c3d4e5f6a7b8c9');
    if (process.env.CERT_PDF_OUT) writeFileSync(`${process.env.CERT_PDF_OUT}-${_k}.pdf`, bytes);
  });
});
