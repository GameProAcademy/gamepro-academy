/** Locales supported by the student experience. The admin panel is pt-BR only. */
export const LOCALES = ['pt-BR', 'en', 'es', 'fr', 'pt-PT'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'pt-BR';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Flag asset id per locale (SVG files shipped with the app; never emoji). */
export const LOCALE_FLAG: Record<Locale, 'br' | 'us' | 'es' | 'fr' | 'pt'> = {
  'pt-BR': 'br',
  en: 'us',
  es: 'es',
  fr: 'fr',
  'pt-PT': 'pt',
};

export const TRANSLATION_STATUSES = ['untranslated', 'draft', 'in_review', 'published'] as const;
export type TranslationStatus = (typeof TRANSLATION_STATUSES)[number];
