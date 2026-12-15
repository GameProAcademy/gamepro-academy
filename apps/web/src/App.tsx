import { useTranslation } from 'react-i18next';
import { LanguageSelector } from './components/LanguageSelector';

export function App() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-white/5 bg-ink/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <a href="/" className="flex items-center gap-2" aria-label="GamePro Academy">
            <img
              src="/gamepro-logo.png"
              alt="GamePro"
              width={132}
              height={28}
              className="h-7 w-auto"
            />
            <span className="text-sm font-semibold tracking-widest text-lime-brand">ACADEMY</span>
          </a>
          <nav className="flex items-center gap-2">
            <LanguageSelector />
            <a
              href="/login"
              className="flex min-h-11 items-center rounded-lg bg-lime-brand px-4 text-sm font-semibold text-ink transition hover:brightness-110"
            >
              {t('nav_login')}
            </a>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16">
        <section className="max-w-2xl">
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl">{t('hero_title')}</h1>
          <p className="mt-4 text-lg text-white/70">{t('hero_subtitle')}</p>
          <a
            href="/courses"
            className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-lime-brand px-5 font-semibold text-lime-brand transition hover:bg-lime-brand hover:text-ink"
          >
            {t('cta_browse')}
          </a>
        </section>
        <section className="mt-16" aria-labelledby="featured">
          <h2 id="featured" className="text-xl font-semibold">
            {t('featured')}
          </h2>
          <p className="mt-4 text-white/60">{t('empty_courses')}</p>
        </section>
      </main>
      <footer className="border-t border-white/5 px-4 py-6 text-center text-xs text-white/50">
        © GamePro Academy. {t('footer_rights')}
      </footer>
    </div>
  );
}
