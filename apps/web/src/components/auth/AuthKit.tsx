/**
 * Auth UI — reproduces the CS2 PRO auth screens (GameProAcademy/cs2-pro-hub@24fdf40:
 * src/components/layout/AuthLayout.tsx, components/ui/{button,input,label,password-input}.tsx,
 * lib/passwordStrength.ts) with the same structure and class composition, mapped to the Academy
 * tokens (primary → lime-brand, card → graphite, border/input → line, muted-foreground → muted-fg,
 * elevated → slate-panel, destructive → danger). Code is copied into this repo; nothing is loaded
 * from CS2 PRO at runtime.
 */
import { Eye, EyeOff } from 'lucide-react';
import {
  forwardRef,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cx } from '../ui';
import { LanguageSelector } from '../LanguageSelector';
import loginCover from '../../assets/auth/login-cover.jpg';
import { AcademyBrand } from '../Brand';

/** Academy rule (stricter than CS2 PRO's 6): the form and docs use the same constant. */
export const MIN_PASSWORD_LENGTH = 8;

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export type PasswordLevel = 'empty' | 'tooShort' | 'weak' | 'fair' | 'good' | 'strong';

/** Same scoring as CS2 PRO lib/passwordStrength.ts (advisory only; the hard rule is the minimum). */
export function passwordScore(pw: string): number {
  if (pw.length < MIN_PASSWORD_LENGTH) return 0;
  if (/^(.)\1*$/.test(pw)) return 1;
  let s = 1;
  if (pw.length >= 10) s += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s += 1;
  if (/\d/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw)) s += 1;
  return Math.min(4, s);
}

export function passwordLevel(pw: string): PasswordLevel {
  if (pw.length === 0) return 'empty';
  const s = passwordScore(pw);
  if (s === 0) return 'tooShort';
  return s <= 1 ? 'weak' : s === 2 ? 'fair' : s === 3 ? 'good' : 'strong';
}

/* ---------------------------------------------------------------- primitives (shadcn shapes) */

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-lime-brand disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-9 px-4 py-2';

export const BUTTON_VARIANT = {
  default: 'bg-lime-brand text-ink shadow hover:bg-lime-brand/90',
  outline: 'border border-line bg-ink shadow-sm hover:bg-slate-panel hover:text-white',
  ghost: 'hover:bg-slate-panel hover:text-white',
} as const;

export function authButtonClass(variant: keyof typeof BUTTON_VARIANT = 'default', extra?: string) {
  return cx(BUTTON_BASE, BUTTON_VARIANT[variant], extra);
}

export function AuthButton({
  variant = 'default',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_VARIANT }) {
  return <button type="button" {...props} className={authButtonClass(variant, className)} />;
}

export function AuthButtonLink({
  to,
  variant = 'default',
  className,
  children,
}: {
  to: string;
  variant?: keyof typeof BUTTON_VARIANT;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={authButtonClass(variant, className)}>
      {children}
    </Link>
  );
}

const INPUT_CLASS =
  'flex h-9 w-full rounded-md border border-line bg-transparent px-3 py-1 text-base shadow-sm transition-colors placeholder:text-muted-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-lime-brand disabled:cursor-not-allowed disabled:opacity-50 md:text-sm';

export const AuthInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function AuthInput({ className, ...props }, ref) {
    return <input ref={ref} {...props} className={cx(INPUT_CLASS, className)} />;
  },
);

export function AuthLabel({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      {...props}
      className={cx(
        'text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        className,
      )}
    />
  );
}

/** Masked field with a show/hide toggle; the toggle only swaps `type` and never submits. */
export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>
>(function PasswordInput({ className, ...props }, ref) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const reactId = useId();
  const controls = props.id ?? reactId;
  return (
    <div className="relative">
      <AuthInput
        {...props}
        id={controls}
        ref={ref}
        type={visible ? 'text' : 'password'}
        className={cx('pr-11', className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('cs2auth.password_hide') : t('cs2auth.password_show')}
        aria-pressed={visible}
        aria-controls={controls}
        disabled={props.disabled}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-fg transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-brand disabled:opacity-50"
      >
        {visible ? (
          <EyeOff className="size-4" aria-hidden />
        ) : (
          <Eye className="size-4" aria-hidden />
        )}
      </button>
    </div>
  );
});

export function AuthAlert({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs leading-relaxed text-white"
    >
      {children}
    </p>
  );
}

export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-md border border-lime-brand/30 bg-lime-brand/10 px-3 py-2 text-xs leading-relaxed text-white"
    >
      {children}
    </p>
  );
}

/* ---------------------------------------------------------------- layout */

/** Split auth layout: form card on one side, cover art on the other (lg+). */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  legalLinks = false,
}: {
  title: string;
  subtitle?: string | undefined;
  children: ReactNode;
  footer?: ReactNode;
  /** Privacy/Terms links: only /login and /register show them (same rule as CS2 PRO). */
  legalLinks?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      data-auth-layout
      className="relative min-h-screen overflow-x-hidden bg-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
    >
      <div className="relative flex min-h-screen items-center justify-center px-4 py-10 sm:px-8">
        <div
          className="grid-backdrop pointer-events-none absolute inset-0 opacity-30"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-40 left-1/2 size-[32rem] -translate-x-1/2 rounded-full bg-lime-brand/10 blur-3xl"
          aria-hidden
        />
        <main className="relative w-full max-w-md">
          <div className="rounded-2xl border border-line/70 bg-graphite/70 p-6 shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <AcademyBrand />
              <div className="shrink-0">
                <LanguageSelector />
              </div>
            </div>
            <div className="mt-7">
              <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-2 text-sm leading-relaxed text-muted-fg">{subtitle}</p>
              ) : null}
            </div>
            <div className="mt-6">{children}</div>
          </div>
          {footer ? <div className="mt-6 text-center text-sm">{footer}</div> : null}
          {legalLinks ? <LegalLinks className="mt-6" /> : null}
        </main>
      </div>
      <div className="relative hidden overflow-hidden lg:block">
        <img
          src={loginCover}
          alt=""
          aria-hidden
          className="absolute inset-0 size-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-tr from-ink via-ink/70 to-transparent"
          aria-hidden
        />
        <div className="relative flex h-full flex-col justify-end p-10 xl:p-14">
          <p className="font-mono text-xs uppercase tracking-[0.32em] text-lime-brand">GamePro</p>
          <p className="mt-3 max-w-lg text-balance font-display text-2xl font-bold uppercase leading-tight tracking-tight text-white">
            {t('cs2auth.brand_tagline')}
          </p>
        </div>
      </div>
    </div>
  );
}

/** GamePro legal documents (same documents and URLs as gamepro.network), opened in a new tab. */
export const LEGAL_URLS = {
  privacy: 'https://gamepro.network/privacy',
  terms: 'https://gamepro.network/terms',
} as const;

export function LegalLinks({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={`${t('cs2auth.legal_privacy')} · ${t('cs2auth.legal_terms')}`}
      className={className}
      data-legal-links
    >
      <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-fg">
        <li>
          <a
            href={LEGAL_URLS.privacy}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white hover:underline"
          >
            {t('cs2auth.legal_privacy')}
          </a>
        </li>
        <li>
          <a
            href={LEGAL_URLS.terms}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white hover:underline"
          >
            {t('cs2auth.legal_terms')}
          </a>
        </li>
      </ul>
    </nav>
  );
}
