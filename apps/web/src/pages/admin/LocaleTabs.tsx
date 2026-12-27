import { LOCALES, type Locale } from '@gamepro/shared';
import { Flag, LOCALE_LABEL } from '../../components/LanguageSelector';
import { cx } from '../../components/ui';

export function LocaleTabs({
  value,
  onChange,
  statusOf,
}: {
  value: Locale;
  onChange: (l: Locale) => void;
  statusOf: (l: Locale) => string | undefined;
}) {
  return (
    <div
      role="tablist"
      aria-label="Idioma do conteúdo"
      className="flex flex-wrap gap-1 border-b border-line"
    >
      {LOCALES.map((l) => {
        const st = statusOf(l);
        return (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={value === l}
            aria-label={LOCALE_LABEL[l]}
            onClick={() => onChange(l)}
            className={cx(
              'flex min-h-10 items-center gap-2 rounded-md border px-3 text-xs max-sm:flex-1 max-sm:justify-center max-sm:px-1 font-medium transition-colors',
              value === l
                ? 'border-lime-brand/30 bg-lime-brand/10 text-lime-brand'
                : 'border-transparent text-muted-fg hover:text-white',
            )}
          >
            <Flag locale={l} />
            <span className="hidden sm:inline">{LOCALE_LABEL[l]}</span>
            <span
              className={cx(
                'h-2 w-2 rounded-full',
                st === 'published' ? 'bg-lime-brand' : st ? 'bg-amber-400' : 'bg-white/20',
              )}
              aria-label={st ?? 'não traduzido'}
            />
          </button>
        );
      })}
    </div>
  );
}

export const TR_STATUS_OPTIONS = [
  ['draft', 'Rascunho'],
  ['in_review', 'Em revisão'],
  ['published', 'Publicado'],
] as const;
