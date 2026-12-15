import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LOCALES, LOCALE_FLAG, type Locale } from '@gamepro/shared';
import { storeLocale } from '../i18n';
import br from '../assets/flags/br.svg';
import us from '../assets/flags/us.svg';
import es from '../assets/flags/es.svg';
import fr from '../assets/flags/fr.svg';
import pt from '../assets/flags/pt.svg';

const FLAGS = { br, us, es, fr, pt } as const;

export const LOCALE_LABEL: Record<Locale, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  'pt-PT': 'Português (Portugal)',
};

export function Flag({ locale }: { locale: Locale }) {
  return (
    <img
      src={FLAGS[LOCALE_FLAG[locale]]}
      alt=""
      aria-hidden="true"
      width={20}
      height={14}
      className="rounded-[2px] shadow-sm"
    />
  );
}

export function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const current = i18n.language as Locale;

  function choose(locale: Locale) {
    storeLocale(locale);
    void i18n.changeLanguage(locale);
    setOpen(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${t('language')}: ${LOCALE_LABEL[current]}`}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-white/10 px-3 text-sm hover:border-lime-brand/60 focus-visible:outline-2 focus-visible:outline-lime-brand"
      >
        <Flag locale={current} />
        <span className="hidden sm:inline">{LOCALE_LABEL[current]}</span>
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('language')}
          className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-xl border border-white/10 bg-graphite shadow-xl"
        >
          {LOCALES.map((locale) => (
            <li key={locale} role="option" aria-selected={locale === current}>
              <button
                type="button"
                onClick={() => choose(locale)}
                className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm hover:bg-white/5 aria-selected:text-lime-brand"
              >
                <Flag locale={locale} />
                <span className={locale === current ? 'text-lime-brand' : ''}>
                  {LOCALE_LABEL[locale]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
