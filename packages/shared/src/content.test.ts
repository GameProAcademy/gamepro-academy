import { describe, expect, it } from 'vitest';
import { pageDocument, quizInput, safeHref } from './content';

const opt = (label: string, is_correct: boolean) => ({
  is_correct,
  translations: { 'pt-BR': { label } },
});

describe('quizInput', () => {
  it('accepts a valid single and multiple question', () => {
    const r = quizInput.safeParse({
      questions: [
        {
          kind: 'single',
          translations: { 'pt-BR': { prompt: 'P?' } },
          options: [opt('a', true), opt('b', false)],
        },
        {
          kind: 'multiple',
          translations: { 'pt-BR': { prompt: 'Q?' } },
          options: [opt('a', true), opt('b', true), opt('c', false)],
        },
      ],
    });
    expect(r.success).toBe(true);
    expect(r.success && r.data.pass_percent).toBe(70);
  });
  it('rejects single with two correct, multiple with none, missing pt-BR', () => {
    expect(
      quizInput.safeParse({
        questions: [
          {
            kind: 'single',
            translations: { 'pt-BR': { prompt: 'P' } },
            options: [opt('a', true), opt('b', true)],
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      quizInput.safeParse({
        questions: [
          {
            kind: 'multiple',
            translations: { 'pt-BR': { prompt: 'P' } },
            options: [opt('a', false), opt('b', false)],
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      quizInput.safeParse({
        questions: [
          {
            kind: 'single',
            translations: { en: { prompt: 'P' } },
            options: [opt('a', true), opt('b', false)],
          },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('page builder', () => {
  it('safeHref blocks javascript:, data:, protocol-relative and http', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      '//evil.example',
      'http://x.com',
      ' /a"b',
    ]) {
      expect(safeHref.safeParse(bad).success, bad).toBe(false);
    }
    for (const ok of ['/courses', '/courses/mira?x=1', 'https://gamepro.network/terms']) {
      expect(safeHref.safeParse(ok).success, ok).toBe(true);
    }
  });
  it('validates a document and rejects unknown block types', () => {
    expect(
      pageDocument.safeParse({
        version: 1,
        blocks: [{ id: 'a', type: 'hero', title: 'Oi', map: 'de_mirage' }],
      }).success,
    ).toBe(true);
    expect(
      pageDocument.safeParse({ version: 1, blocks: [{ id: 'a', type: 'html', html: '<script>' }] })
        .success,
    ).toBe(false);
  });
});
