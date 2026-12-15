import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LogOut, Search, Shield, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { LanguageSelector } from './LanguageSelector';

export function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="GamePro Academy">
      <img src="/gamepro-logo.png" alt="" width={132} height={28} className="h-6 w-auto sm:h-7" />
      <span className="text-xs font-semibold tracking-[0.25em] text-lime-brand">ACADEMY</span>
    </Link>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { session, isStaff, signOut } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  function search(e: FormEvent) {
    e.preventDefault();
    navigate(`/courses?q=${encodeURIComponent(q.trim())}`);
  }

  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm transition ${isActive ? 'text-lime-brand' : 'text-white/75 hover:text-white'}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:p-3">
        {t('skip_to_content')}
      </a>
      <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 py-2.5">
          <Logo />
          <nav className="ml-2 hidden items-center md:flex" aria-label="Principal">
            <NavLink to="/" end className={link}>
              {t('nav_home')}
            </NavLink>
            <NavLink to="/courses" className={link}>
              {t('nav_courses')}
            </NavLink>
          </nav>
          <form
            onSubmit={search}
            role="search"
            className="ml-auto hidden flex-1 sm:block sm:max-w-xs"
          >
            <label className="relative block">
              <span className="sr-only">{t('search_placeholder')}</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/40" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('search_placeholder')}
                className="min-h-10 w-full rounded-lg border border-white/10 bg-graphite pr-3 pl-9 text-sm outline-none focus:border-lime-brand"
              />
            </label>
          </form>
          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <LanguageSelector />
            {session ? (
              <>
                {isStaff && (
                  <Link
                    to="/admin"
                    className="hidden min-h-11 items-center gap-1 rounded-lg px-3 text-sm text-white/75 hover:text-lime-brand sm:flex"
                  >
                    <Shield className="h-4 w-4" /> {t('nav_admin')}
                  </Link>
                )}
                <Link
                  to="/profile"
                  aria-label={t('nav_profile')}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-white/5"
                >
                  <User className="h-5 w-5" />
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut().then(() => navigate('/'))}
                  aria-label={t('nav_logout')}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-white/5"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="flex min-h-11 items-center rounded-lg bg-lime-brand px-4 text-sm font-semibold text-ink hover:brightness-110"
              >
                {t('nav_login')}
              </Link>
            )}
          </div>
        </div>
        <nav className="flex border-t border-white/5 md:hidden" aria-label="Principal (mobile)">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex-1 py-2 text-center text-sm ${isActive ? 'text-lime-brand' : 'text-white/70'}`
            }
          >
            {t('nav_home')}
          </NavLink>
          <NavLink
            to="/courses"
            className={({ isActive }) =>
              `flex-1 py-2 text-center text-sm ${isActive ? 'text-lime-brand' : 'text-white/70'}`
            }
          >
            {t('nav_courses')}
          </NavLink>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-8">
        {children}
      </main>
      <footer className="border-t border-white/5 px-4 py-6 text-center text-xs text-white/45">
        © {new Date().getFullYear()} GamePro Academy. {t('footer_rights')}
      </footer>
    </div>
  );
}
