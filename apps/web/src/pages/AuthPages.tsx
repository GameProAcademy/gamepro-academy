/**
 * Login / register / password recovery — same screens and flows as CS2 PRO
 * (cs2-pro-hub@24fdf40 src/routes/login.tsx, register.tsx, reset-password.tsx), on the Academy's
 * own Supabase Auth. Deliberately NOT carried over (CS2 PRO-only features the Academy does not
 * have): FACEIT sign-in, Turnstile captcha, MFA step, account-lifecycle precheck, optional
 * profile fields (country/level/platform/goal), marketing/terms consent and legal links.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth';
import { db } from '../lib/supabase';
import { env } from '../lib/env';
import {
  AuthAlert,
  AuthButton,
  AuthButtonLink,
  AuthInput,
  AuthLabel,
  AuthLayout,
  AuthNotice,
  MIN_PASSWORD_LENGTH,
  PasswordInput,
  isValidEmail,
  passwordLevel,
  passwordScore,
} from '../components/auth/AuthKit';
import { cx } from '../components/ui';
import { readCallbackOutcome, silentAttemptAllowed, startGameProIdSignIn } from '../lib/gameproId';

/** Only same-site relative paths are allowed as post-login redirects (no open redirect). */
export function safeNext(value: string | null): string {
  return value && /^\/(?!\/)[\w\-/?=&.%]*$/.test(value) ? value : '/';
}

const k = (key: string) => `cs2auth.${key}`;

/* ------------------------------------------------------------------------------------ login */

export function LoginPage({ initialMode = 'signIn' }: { initialMode?: 'signIn' | 'forgot' }) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'signIn' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const next = safeNext(params.get('next'));
  const gp = params.get('gp');
  const gpOutcome = gp ? readCallbackOutcome(window.location.search, window.location.hash) : 'ok';
  const gpFailed = gp === '1' && gpOutcome === 'error';
  // Single sign-on: with no session here, ask the GamePro ID once per tab session without showing
  // anything (prompt=none). Signed in there → signed in here; otherwise this form stays.
  const [silentPending, setSilentPending] = useState(
    () => !gp && silentAttemptAllowed(typeof window === 'undefined' ? null : window.sessionStorage),
  );
  useEffect(() => {
    if (!silentPending || session) return;
    let cancelled = false;
    void (async () => {
      const { data } = await db().auth.getSession();
      if (cancelled) return;
      if (data.session) return;
      if (!(await startGameProIdSignIn(next, true)) && !cancelled) setSilentPending(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [silentPending, session, next]);

  if (session && mode === 'signIn') return <Navigate to={next} replace />;
  if (silentPending) return null;

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    if (!email.trim()) return setError(t(k('login_emailRequired')));
    if (!isValidEmail(email)) return setError(t(k('login_emailInvalid')));
    setLoading(true);
    const { error: err } = await db().auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    // Generic message: never reveal whether the account exists (anti-enumeration).
    if (err) return setError(t(k('login_genericError')));
    navigate(next, { replace: true });
  }

  async function handleForgot(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    if (!email.trim()) return setError(t(k('login_emailRequired')));
    if (!isValidEmail(email)) return setError(t(k('login_emailInvalid')));
    setLoading(true);
    const { error: err } = await db().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    // Rate limits / transport failures are surfaced; account existence never is.
    if (err && err.status && err.status >= 429) return setError(t(k('login_genericError')));
    setNotice(t(k('login_forgotSent')));
  }

  const isForgot = mode === 'forgot';
  return (
    <AuthLayout
      legalLinks={initialMode === 'signIn'}
      title={isForgot ? t(k('login_forgotTitle')) : t(k('login_title'))}
      subtitle={isForgot ? t(k('login_forgotSubtitle')) : t(k('login_subtitle'))}
      footer={
        isForgot ? null : (
          <Link to="/register" className="font-medium text-lime-brand hover:underline">
            {t(k('register_submit'))}
          </Link>
        )
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => void (isForgot ? handleForgot(e) : handleSignIn(e))}
      >
        <div className="space-y-2">
          <AuthLabel htmlFor="email">{t(k('login_email'))}</AuthLabel>
          <AuthInput
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder={t(k('login_emailPlaceholder'))}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            required
          />
        </div>
        {!isForgot ? (
          <div className="space-y-2">
            <AuthLabel htmlFor="password">{t(k('login_password'))}</AuthLabel>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>
        ) : null}
        {error ? <AuthAlert>{error}</AuthAlert> : null}
        {!error && gpFailed && !isForgot ? (
          <AuthAlert>{t(k('login_gameproFailed'))}</AuthAlert>
        ) : null}
        {notice ? <AuthNotice>{notice}</AuthNotice> : null}
        <AuthButton type="submit" className="w-full" disabled={loading}>
          {loading
            ? isForgot
              ? t(k('login_forgotSending'))
              : t(k('login_loading'))
            : isForgot
              ? t(k('login_forgotSubmit'))
              : t(k('login_submit'))}
        </AuthButton>
        <AuthButton
          variant="ghost"
          className="w-full"
          disabled={loading}
          onClick={() => {
            setMode(isForgot ? 'signIn' : 'forgot');
            setError(null);
            setNotice(null);
            setPassword('');
          }}
        >
          {isForgot ? t(k('login_backToLogin')) : t(k('login_forgot'))}
        </AuthButton>
        {!isForgot ? (
          <AuthButton
            className="w-full"
            disabled={loading}
            data-gamepro-id-login
            onClick={() => void startGameProIdSignIn(next)}
          >
            <img src="/gamepro-icon.png" alt="" className="mr-2 inline size-4 align-[-2px]" />
            {t(k('login_gameproId'))}
          </AuthButton>
        ) : null}
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  return <LoginPage initialMode="forgot" />;
}

/* --------------------------------------------------------------------------------- register */

const METER: Record<number, string> = {
  1: 'bg-danger',
  2: 'bg-warning',
  3: 'bg-lime-brand/70',
  4: 'bg-lime-brand',
};
const LEVEL_TEXT: Record<string, string> = {
  weak: 'text-danger',
  fair: 'text-warning',
  good: 'text-lime-brand/80',
  strong: 'text-lime-brand',
};

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const score = passwordScore(password);
  const pwLevel = passwordLevel(password);
  const mismatch = confirm.length > 0 && password !== confirm;

  if (session && !done) return <Navigate to="/" replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    if (!email.trim()) return setError(t(k('login_emailRequired')));
    if (!isValidEmail(email)) return setError(t(k('login_emailInvalid')));
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t(k('register_passwordMin')));
    if (password !== confirm) return setError(t(k('register_passwordMismatch')));
    setLoading(true);
    const { error: err } = await db().auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          display_name: name.trim() || nickname.trim() || email.split('@')[0],
          ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
          locale: i18n.language,
        },
      },
    });
    setLoading(false);
    // Generic: never says whether the e-mail is already registered.
    if (err) return setError(t(k('register_genericError')));
    // Lets the API record the sign-up IP (server side, from the edge). Fire-and-forget: a
    // failure here never affects the sign-up.
    if (env.apiUrl) {
      void fetch(`${env.apiUrl}/v1/public/signup-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
        keepalive: true,
      }).catch(() => undefined);
    }
    setDone(true);
  }

  if (done) {
    return (
      <AuthLayout title={t(k('register_successTitle'))} subtitle={t(k('register_checkEmail'))}>
        <AuthButtonLink to="/login" className="w-full">
          {t(k('register_signIn'))}
        </AuthButtonLink>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      legalLinks
      title={t(k('register_title'))}
      subtitle={t(k('register_subtitle'))}
      footer={
        <span className="text-muted-fg">
          {t(k('register_hasAccount'))}{' '}
          <Link to="/login" className="font-medium text-lime-brand hover:underline">
            {t(k('register_signIn'))}
          </Link>
        </span>
      }
    >
      <form noValidate className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
        <div className="space-y-2">
          <AuthLabel htmlFor="name">{t(k('register_name'))}</AuthLabel>
          <AuthInput
            id="name"
            autoComplete="name"
            maxLength={80}
            placeholder={t(k('vgl53_register_namePlaceholder'))}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading}
          />
        </div>
        <div className="space-y-2">
          <AuthLabel htmlFor="nickname">{t(k('register_nickname'))}</AuthLabel>
          <AuthInput
            id="nickname"
            autoComplete="nickname"
            maxLength={40}
            placeholder={t(k('vgl53_register_nickPlaceholder'))}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            disabled={loading}
          />
        </div>
        <div className="space-y-2">
          <AuthLabel htmlFor="email">{t(k('register_email'))}</AuthLabel>
          <AuthInput
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t(k('login_emailPlaceholder'))}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <AuthLabel htmlFor="password">{t(k('register_password'))}</AuthLabel>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              aria-describedby="password-strength"
              aria-invalid={password.length > 0 && password.length < MIN_PASSWORD_LENGTH}
              required
            />
          </div>
          <div className="space-y-2">
            <AuthLabel htmlFor="confirm">{t(k('register_confirmPassword'))}</AuthLabel>
            <PasswordInput
              id="confirm"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              disabled={loading}
              aria-describedby="password-match"
              aria-invalid={mismatch}
              required
            />
            {mismatch ? (
              <p id="password-match" className="text-xs text-danger" data-password-mismatch>
                {t(k('register_passwordMismatch'))}
              </p>
            ) : null}
          </div>
        </div>
        <div id="password-strength" className="space-y-1.5" data-password-level={pwLevel}>
          <div className="grid grid-cols-4 gap-1" aria-hidden>
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={cx(
                  'h-1.5 rounded-full transition-colors duration-300',
                  i <= score ? METER[score] : 'bg-slate-panel',
                )}
              />
            ))}
          </div>
          <p className="flex flex-wrap justify-between gap-2 text-xs">
            <span className={pwLevel === 'tooShort' ? 'text-danger' : 'text-muted-fg'}>
              {t(k('vgl53_register_minRule')).replace('{n}', String(MIN_PASSWORD_LENGTH))}
            </span>
            {pwLevel !== 'empty' && pwLevel !== 'tooShort' ? (
              <span className={cx('font-medium', LEVEL_TEXT[pwLevel])}>
                {t(k(`vgl53_register_strength_${pwLevel}`))}
              </span>
            ) : null}
          </p>
        </div>
        {error ? <AuthAlert>{error}</AuthAlert> : null}
        <AuthButton type="submit" className="w-full" disabled={loading}>
          {loading ? t(k('register_submitting')) : t(k('register_submit'))}
        </AuthButton>
      </form>
    </AuthLayout>
  );
}

/** Kept for existing links/e-mails that still point to /signup. */
export function SignupPage() {
  return <Navigate to="/register" replace />;
}

/* ---------------------------------------------------------------------------- reset password */

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Supabase exchanges the recovery link for a session before this mounts;
    // onAuthStateChange also fires PASSWORD_RECOVERY on slower exchanges.
    let active = true;
    const { data: sub } = db().auth.onAuthStateChange((_event, session) => {
      if (active && session) setHasRecoverySession(true);
    });
    void db()
      .auth.getSession()
      .then(({ data }) => {
        if (!active) return;
        setHasRecoverySession(Boolean(data.session));
        setReady(true);
      });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t(k('register_passwordMin')));
    if (password !== confirm) return setError(t(k('register_passwordMismatch')));
    setLoading(true);
    const { error: err } = await db().auth.updateUser({ password });
    setLoading(false);
    if (err) return setError(t(k('reset_genericError')));
    setDone(true);
  }

  if (done) {
    return (
      <AuthLayout title={t(k('reset_title'))} subtitle={t(k('reset_success'))}>
        <AuthButtonLink to="/login" className="w-full">
          {t(k('login_submit'))}
        </AuthButtonLink>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t(k('reset_title'))} subtitle={t(k('reset_subtitle'))}>
      {ready && !hasRecoverySession ? (
        <div className="space-y-4">
          <AuthAlert>{t(k('reset_invalidLink'))}</AuthAlert>
          <AuthButtonLink to="/forgot-password" variant="outline" className="w-full">
            {t(k('login_forgot'))}
          </AuthButtonLink>
          <AuthButtonLink to="/login" variant="ghost" className="w-full">
            {t(k('login_backToLogin'))}
          </AuthButtonLink>
        </div>
      ) : (
        <form noValidate className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-2">
            <AuthLabel htmlFor="new-password">{t(k('reset_newPassword'))}</AuthLabel>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading || !ready}
              required
            />
          </div>
          <div className="space-y-2">
            <AuthLabel htmlFor="confirm-password">{t(k('reset_confirmPassword'))}</AuthLabel>
            <PasswordInput
              id="confirm-password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              disabled={loading || !ready}
              required
            />
          </div>
          {error ? <AuthAlert>{error}</AuthAlert> : null}
          <AuthButton type="submit" className="w-full" disabled={loading || !ready}>
            {loading ? t(k('reset_submitting')) : t(k('reset_submit'))}
          </AuthButton>
          <AuthButtonLink to="/login" variant="ghost" className="w-full">
            {t(k('login_backToLogin'))}
          </AuthButtonLink>
        </form>
      )}
    </AuthLayout>
  );
}
