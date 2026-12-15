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

  it('publish requires published pt-BR', () => {
    expect(primaryReadyForPublish({ en: { status: 'published', title: 'x' } })).toBe(false);
    expect(primaryReadyForPublish({ 'pt-BR': { status: 'draft', title: 'x' } })).toBe(false);
    expect(primaryReadyForPublish({ 'pt-BR': { status: 'published', title: 'x' } })).toBe(true);
  });
});
