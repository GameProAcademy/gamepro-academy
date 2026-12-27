import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download, LayoutGrid, LogOut, Search, Shield, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { openGameProApp, useGameProApp } from '../lib/gameproApp';
import { AchievementWatcher } from './achievements/AchievementToast';
import { PaymentNotice } from './PaymentNotice';
import { LanguageSelector } from './LanguageSelector';
import { AcademyBrand } from './Brand';

/** The single official lockup (header, auth screens and e-mails). */
export const Logo = AcademyBrand;

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { session, isStaff, signOut } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const app = useGameProApp();
  const appLabel = app === 'inside' ? t('app_switch_area') : t('app_install');
  const AppIcon = app === 'inside' ? LayoutGrid : Download;
  const appItem = app === 'available' || app === 'inside';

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
      <header className="glass-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1300px] items-center gap-1 px-3 py-2.5 min-[360px]:gap-2 sm:gap-3 sm:px-4">
          <Logo />
          <nav className="ml-2 hidden items-center lg:flex" aria-label="Principal">
            <NavLink to="/" end className={link}>
              {t('nav_home')}
            </NavLink>
            {session ? (
              <NavLink to="/my-courses" className={link}>
                {t('lms.nav_my_courses')}
              </NavLink>
            ) : null}
            <NavLink to="/courses" className={link}>
              {t('lms.nav_explore')}
            </NavLink>
            {appItem && (
              <button
                type="button"
                onClick={openGameProApp}
                className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap text-white/75 transition hover:text-white"
              >
                <AppIcon className="h-4 w-4" aria-hidden="true" /> {appLabel}
              </button>
            )}
          </nav>
          <form
            onSubmit={search}
            role="search"
            className="ml-auto hidden min-w-0 flex-1 sm:block sm:max-w-xs"
          >
            <label className="relative block">
              <span className="sr-only">{t('search_placeholder')}</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-fg" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('search_placeholder')}
                className="min-h-10 w-full rounded-lg border border-line bg-graphite pr-3 pl-9 text-sm outline-none focus:border-lime-brand"
              />
            </label>
          </form>
          <div className="ml-auto flex items-center gap-0.5 sm:ml-0 sm:gap-2">
            <LanguageSelector />
            {session ? (
              <>
                {isStaff && (
                  <Link
                    to="/admin"
                    aria-label={t('nav_admin')}
                    className="hidden min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-sm text-white/75 hover:text-lime-brand sm:flex xl:px-3"
                  >
                    <Shield className="h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
                    <span className="hidden xl:inline">{t('nav_admin')}</span>
                  </Link>
                )}
                <Link
                  to="/profile"
                  aria-label={t('nav_profile')}
                  className="flex min-h-11 min-w-9 min-[360px]:min-w-10 sm:min-w-11 items-center justify-center rounded-lg hover:bg-slate-panel"
                >
                  <User className="h-5 w-5" />
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut().then(() => navigate('/'))}
                  aria-label={t('nav_logout')}
                  className="flex min-h-11 min-w-9 min-[360px]:min-w-10 sm:min-w-11 items-center justify-center rounded-lg hover:bg-slate-panel"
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
        <nav className="flex border-t border-line/70 lg:hidden" aria-label="Principal (mobile)">
          {(
            [
              ['/', 'nav_home', true],
              ...(session ? ([['/my-courses', 'lms.nav_my_courses', false]] as const) : []),
              ['/courses', 'lms.nav_explore', false],
            ] as const
          ).map(([to, label, end]) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-11 flex-auto items-center justify-center px-1 text-xs whitespace-nowrap min-[360px]:text-[13px] min-[400px]:text-sm ${isActive ? 'text-lime-brand' : 'text-white/70'}`
              }
            >
              {t(label)}
            </NavLink>
          ))}
          {appItem && (
            <button
              type="button"
              onClick={openGameProApp}
              className="flex min-h-11 flex-auto items-center justify-center px-1 text-xs whitespace-nowrap min-[360px]:text-[13px] text-white/70 min-[400px]:text-sm"
            >
              {appLabel}
            </button>
          )}
          {/* The header link does not fit on phones: staff reach the admin from here. */}
          {session && isStaff && (
            <NavLink
              to="/admin"
              aria-label={t('nav_admin')}
              className={({ isActive }) =>
                `flex min-h-11 w-10 shrink-0 min-[360px]:w-12 items-center justify-center border-l border-line/70 sm:hidden ${isActive ? 'text-lime-brand' : 'text-white/70'}`
              }
            >
              <Shield className="h-5 w-5" aria-hidden="true" />
            </NavLink>
          )}
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1300px] flex-1 px-4 py-8">
        {children}
      </main>
      {session ? <AchievementWatcher userId={session.user.id} /> : null}
      {session ? <PaymentNotice userId={session.user.id} /> : null}
      <footer className="border-t border-line/70 px-4 py-6 text-center text-xs text-muted-fg">
        © {new Date().getFullYear()} GamePro Academy. {t('footer_rights')}
      </footer>
    </div>
  );
}
