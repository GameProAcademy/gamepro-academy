import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LOCALES, LOCALE_FLAG, type Locale } from '@gamepro/shared';
import { useAuth } from '../lib/auth';
import { cx } from './ui';
import br from '../assets/flags/br.svg';
import us from '../assets/flags/us.svg';
import es from '../assets/flags/es.svg';
import fr from '../assets/flags/fr.svg';
import pt from '../assets/flags/pt.svg';

const FLAGS = { br, us, es, fr, pt } as const;

/** Same labels and order as the CS2 PRO selector (gamepro.network, LOCALE_OPTIONS). */
export const LOCALE_LABEL: Record<Locale, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  'pt-PT': 'Português (Portugal)',
};

/** Flag as a local SVG (no emoji: Windows has no flag glyphs). Decorative next to its label. */
export function Flag({ locale }: { locale: Locale }) {
  return (
    <img
      src={FLAGS[LOCALE_FLAG[locale]]}
      alt=""
      aria-hidden="true"
      width={16}
      height={12}
      className="inline-block h-3 w-4 shrink-0 rounded-[2px] object-cover ring-1 ring-black/15 ring-inset"
    />
  );
}

/**
 * Language selector reproducing the CS2 PRO one (Radix/shadcn Select look): compact trigger with
 * globe + flag + chevron, popover list with flag + name, cyan highlight and a check on the current
 * language. Keyboard: ↑/↓/Home/End move, Enter/Space choose, Esc or a click outside close.
 */
export function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const { setLocale } = useAuth();
  const current = (LOCALES as readonly string[]).includes(i18n.language)
    ? (i18n.language as Locale)
    : 'pt-BR';
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(LOCALES.indexOf(current));
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    list.current?.focus();
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  function openMenu() {
    setActive(LOCALES.indexOf(current));
    setOpen(true);
  }

  function choose(locale: Locale) {
    void setLocale(locale);
    setOpen(false);
    trigger.current?.focus();
  }

  function onListKey(e: KeyboardEvent<HTMLUListElement>) {
    const last = LOCALES.length - 1;
    if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') {
      const l = LOCALES[active];
      if (l) choose(l);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      if (e.key === 'Escape') trigger.current?.focus();
      return;
    } else return;
    e.preventDefault();
  }

  return (
    <div ref={root} className="relative" data-language-selector>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${t('language')}: ${LOCALE_LABEL[current]}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            openMenu();
          }
        }}
        className="flex h-9 w-auto cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-line/80 bg-graphite/60 px-2.5 sm:gap-2 sm:px-3 text-xs font-medium shadow-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-lime-brand"
      >
        <Globe className="hidden size-3.5 text-muted-fg sm:block" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <Flag locale={current} />
          <span className="sr-only">{LOCALE_LABEL[current]}</span>
        </span>
        <ChevronDown className="h-4 w-4 opacity-50" aria-hidden="true" />
      </button>
      {open ? (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={t('language')}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKey}
          className="lang-pop absolute right-0 z-50 mt-1 min-w-[8rem] overflow-hidden rounded-md border border-line bg-[oklch(0.213_0.014_252)] p-1 text-white shadow-md focus:outline-none"
        >
          {LOCALES.map((locale, i) => {
            const selected = locale === current;
            return (
              <li
                key={locale}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(locale)}
                className={cx(
                  'relative flex w-full cursor-default select-none items-center whitespace-nowrap rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none',
                  i === active && 'bg-context text-[oklch(0.18_0.03_195)]',
                )}
              >
                <span className="flex items-center gap-2">
                  <Flag locale={locale} />
                  {LOCALE_LABEL[locale]}
                </span>
                {selected ? (
                  <span className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
