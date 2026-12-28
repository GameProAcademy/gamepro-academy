import { describe, expect, it } from 'vitest';
import { lessonContent, mediaKeysOf, releaseDate } from './lessonBlocks';

const key = 'media/2026/12/11111111-2222-3333-4444-555555555555.mp4';

describe('lesson blocks', () => {
  it('accepts a rich document and lists its media keys', () => {
    const doc = {
      v: 1,
      blocks: [
        { type: 'heading', text: 'Mentalidade' },
        { type: 'video', src: key, title: 'Abertura' },
        { type: 'breathing', pattern: 'cyclic-sigh', rounds: 3 },
        { type: 'reflection', id: 'porque', prompt: 'Por que você joga?' },
      ],
    };
    expect(lessonContent.safeParse(doc).success).toBe(true);
    expect(mediaKeysOf(doc)).toEqual([key]);
  });

  it('rejects URLs as media, http links, raw HTML types and duplicate ids', () => {
    const bad = (blocks: unknown[]) => lessonContent.safeParse({ v: 1, blocks }).success;
    expect(bad([{ type: 'image', src: 'https://evil.test/x.png', alt: 'x' }])).toBe(false);
    expect(bad([{ type: 'sources', items: [{ title: 'x', url: 'http://x.test' }] }])).toBe(false);
    expect(bad([{ type: 'html', html: '<script>' }])).toBe(false);
    expect(
      bad([
        { type: 'reflection', id: 'a1', prompt: 'p' },
        { type: 'checklist', id: 'a1', items: ['x'] },
      ]),
    ).toBe(false);
  });

  it('accepts the training tools and rejects uneven tables and charts', () => {
    const ok = (blocks: unknown[]) => lessonContent.safeParse({ v: 1, blocks }).success;
    const img = key.replace('.mp4', '.webp');
    const spots = {
      type: 'hotspots',
      src: img,
      alt: 'Postura',
      points: [{ x: 10, y: 20, title: 'Tela', md: 'Na altura dos olhos' }],
    };
    expect(ok([spots, { type: 'board', id: 'prancheta', title: 'Prancheta' }])).toBe(true);
    expect(mediaKeysOf({ v: 1, blocks: [spots] })).toEqual([img]);
    expect(ok([{ type: 'table', head: ['a', 'b'], rows: [['1', '2', '3']] }])).toBe(false);
    expect(
      ok([
        {
          type: 'chart',
          kind: 'bar',
          title: 'x',
          labels: ['a', 'b'],
          series: [{ name: 's', values: [1, 2, 3] }],
        },
      ]),
    ).toBe(false);
  });

  it('computes the unlock moment from the enrollment date', () => {
    const anchor = new Date('2026-12-27T10:00:00Z');
    expect(releaseDate(anchor, 7).toISOString()).toBe('2027-01-03T10:00:00.000Z');
    expect(releaseDate(anchor, 0).toISOString()).toBe(anchor.toISOString());
  });
});
