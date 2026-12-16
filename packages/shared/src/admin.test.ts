import { describe, expect, it } from 'vitest';
import { courseInput, lessonInput, primaryReadyForPublish } from './admin';

describe('admin contracts', () => {
  it('rejects bad slug and unknown locale', () => {
    expect(courseInput.safeParse({ slug: 'Bad Slug' }).success).toBe(false);
    expect(
      courseInput.safeParse({ slug: 'ok-slug', translations: { de: { title: 'x' } } }).success,
    ).toBe(false);
  });

  it('accepts five-language lesson payload', () => {
    const tr = { title: 't', video_provider: 'dailymotion', video_url: 'https://dai.ly/x8abc12' };
    const r = lessonInput.safeParse({
      translations: { 'pt-BR': tr, en: tr, es: tr, fr: tr, 'pt-PT': tr },
    });
    expect(r.success).toBe(true);
  });

  it('accepts only server-generated object keys', () => {
    const ok = 'pdf/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.pdf';
    expect(
      lessonInput.safeParse({ translations: { 'pt-BR': { title: 'a', pdf_path: ok } } }).success,
    ).toBe(true);
    for (const bad of [
      '../etc/passwd',
      'cover/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.png',
      'pdf/x.pdf',
    ]) {
      expect(
        lessonInput.safeParse({ translations: { 'pt-BR': { title: 'a', pdf_path: bad } } }).success,
      ).toBe(false);
    }
  });

  it('publish requires published pt-BR', () => {
    expect(primaryReadyForPublish({ en: { status: 'published', title: 'x' } })).toBe(false);
    expect(primaryReadyForPublish({ 'pt-BR': { status: 'draft', title: 'x' } })).toBe(false);
    expect(primaryReadyForPublish({ 'pt-BR': { status: 'published', title: 'x' } })).toBe(true);
  });
});

describe('learning tracks', () => {
  it('slugify strips accents and punctuation', async () => {
    const { slugify } = await import('./admin');
    expect(slugify('Conhecimentos Estratégicos')).toBe('conhecimentos-estrategicos');
    expect(slugify('  Bônus!! & Extras ')).toBe('bonus-extras');
  });
  it('track names require pt-BR', async () => {
    const { trackInput } = await import('./admin');
    expect(trackInput.safeParse({ names: { en: 'X' } }).success).toBe(false);
    expect(trackInput.safeParse({ names: { 'pt-BR': 'Trilha' } }).success).toBe(true);
  });
  it('page documents accept track blocks', async () => {
    const { pageDocument } = await import('./content');
    const doc = {
      version: 1,
      blocks: [
        { id: 'a', type: 'track', track: 'treinamento-counter-strike' },
        { id: 'b', type: 'all_tracks' },
      ],
    };
    expect(pageDocument.safeParse(doc).success).toBe(true);
    expect(
      pageDocument.safeParse({
        version: 1,
        blocks: [{ id: 'c', type: 'track', track: 'Bad Slug' }],
      }).success,
    ).toBe(false);
  });
});
