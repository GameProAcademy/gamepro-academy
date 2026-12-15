import { describe, expect, it } from 'vitest';
import { LOCALES } from '@gamepro/shared';
import { resources } from './index';

describe('translations', () => {
  const base = Object.keys(resources['pt-BR'].translation).sort();

  it.each(LOCALES)('%s has every key and no empty value', (locale) => {
    const dict = resources[locale].translation as Record<string, string>;
    expect(Object.keys(dict).sort()).toEqual(base);
    for (const value of Object.values(dict)) expect(value.trim()).not.toBe('');
  });

  it('non pt-BR locales are actually translated (not copies)', () => {
    for (const locale of ['en', 'es', 'fr'] as const) {
      expect(resources[locale].translation.hero_title).not.toBe(
        resources['pt-BR'].translation.hero_title,
      );
    }
  });
});
