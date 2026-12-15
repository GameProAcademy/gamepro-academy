import { describe, expect, it } from 'vitest';
import { LOCALES } from '@gamepro/shared';
import { resources } from './index';

/** Flattens nested namespaces (e.g. cs2auth.login_title) so every leaf is checked. */
function flatten(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (value && typeof value === 'object') Object.assign(out, flatten(value, `${prefix}${key}.`));
    else out[`${prefix}${key}`] = String(value);
  }
  return out;
}

describe('translations', () => {
  const base = Object.keys(flatten(resources['pt-BR'].translation)).sort();

  it.each(LOCALES)('%s has every key and no empty value', (locale) => {
    const dict = flatten(resources[locale].translation);
    expect(Object.keys(dict).sort()).toEqual(base);
    for (const value of Object.values(dict)) expect(value.trim()).not.toBe('');
  });

  it.each(LOCALES)('%s auth copy carries no CS2 PRO product wording', (locale) => {
    for (const [key, value] of Object.entries(flatten(resources[locale].translation))) {
      if (key.startsWith('cs2auth.')) expect(value, key).not.toMatch(/CS2 PRO|Player DNA|INSIGHTS/);
    }
  });

  it('non pt-BR locales are actually translated (not copies)', () => {
    for (const locale of ['en', 'es', 'fr'] as const) {
      expect(resources[locale].translation.hero_title).not.toBe(
        resources['pt-BR'].translation.hero_title,
      );
    }
  });
});
