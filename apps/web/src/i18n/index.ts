import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@gamepro/shared';
import ptBR from './locales/pt-BR.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import ptPT from './locales/pt-PT.json';

export const resources = {
  'pt-BR': { translation: ptBR },
  en: { translation: en },
  es: { translation: es },
  fr: { translation: fr },
  'pt-PT': { translation: ptPT },
} as const;

const STORAGE_KEY = 'gpa.locale';

/** Visitor preference (before login). Signed-in users also persist it in profiles.preferred_locale. */
export function readStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    /* storage unavailable */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language : '';
  if (nav === 'pt-PT') return 'pt-PT';
  const base = nav.slice(0, 2);
  if (base === 'en' || base === 'es' || base === 'fr') return base;
  return DEFAULT_LOCALE;
}

export function storeLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* storage unavailable */
  }
  document.documentElement.lang = locale;
}

void i18n.use(initReactI18next).init({
  resources,
  lng: typeof window !== 'undefined' ? readStoredLocale() : DEFAULT_LOCALE,
  fallbackLng: false,
  returnNull: false,
  interpolation: { escapeValue: false },
});

// The page declares its language from the first visit, not only after a choice (screen readers, GamePro App invite).
if (typeof document !== 'undefined') document.documentElement.lang = i18n.language;

export default i18n;
