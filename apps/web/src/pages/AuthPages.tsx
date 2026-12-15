import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Card, Field } from '../components/ui';
import { useAuth } from '../lib/auth';
import { db } from '../lib/supabase';
import { MapScene } from '../components/vgl/MapScene';
import { HudLabel } from '../components/vgl/TacticalBackdrop';

/** Only same-site relative paths are allowed as post-login redirects (no open redirect). */
export function safeNext(value: string | null): string {
  return value && /^\/(?!\/)[\w\-/?=&.%]*$/.test(value) ? value : '/';
}

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative -mx-4 -my-8 flex min-h-[calc(100dvh-8rem)] items-center justify-center overflow-hidden px-4 py-10">
      <MapScene map="de_inferno" strength={0.45} />
      <Card className="relative w-full max-w-md p-7 vgl-rise">
        <HudLabel>GamePro Academy</HudLabel>
        <h1 className="mt-2 mb-6 text-2xl font-bold">{title}</h1>
        {children}
      </Card>
    </div>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));

  if (session) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(false);
    const { error: err } = await db().auth.signInWithPassword({ email, password });
    setBusy(false);
    // Generic message: never reveal whether the email exists (anti-enumeration).
    if (err) setError(true);
    else navigate(next, { replace: true });
  }

  return (
    <AuthCard title={t('login_title')}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Field
          label={t('email')}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label={t('password')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {t('auth_error')}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {t('nav_login')}
        </Button>
      </form>
      <div className="mt-5 flex flex-col gap-2 text-sm">
        <Link to="/forgot-password" className="text-lime-brand hover:underline">
          {t('forgot_link')}
        </Link>
        <Link to="/signup" className="text-white/70 hover:text-white">
          {t('no_account')}
        </Link>
      </div>
    </AuthCard>
  );
}

export function SignupPage() {
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setState('error');
    setState('busy');
    const { error } = await db().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: { locale: i18n.language },
      },
    });
    setState(error ? 'error' : 'done');
  }

  return (
    <AuthCard title={t('signup_title')}>
      {state === 'done' ? (
        <p role="status" className="text-lime-brand">
          {t('signup_done')}
        </p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <Field
            label={t('email')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label={t('password')}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            hint={t('password_hint')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {state === 'error' && (
            <p role="alert" className="text-sm text-red-300">
              {t('auth_error')}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={state === 'busy'}>
            {t('nav_signup')}
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-5 block text-sm text-white/70 hover:text-white">
        {t('have_account')}
      </Link>
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    await db().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSent(true); // same response whether or not the account exists
  }

  return (
    <AuthCard title={t('forgot_title')}>
      {sent ? (
        <p role="status" className="text-white/80">
          {t('reset_sent')}
        </p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <Field
            label={t('email')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" className="w-full">
            {t('send_reset')}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [state, setState] = useState<'idle' | 'done' | 'error'>('idle');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setState('error');
    const { error } = await db().auth.updateUser({ password });
    setState(error ? 'error' : 'done');
  }

  return (
    <AuthCard title={t('reset_title')}>
      {state === 'done' ? (
        <p role="status" className="text-lime-brand">
          {t('password_updated')}
        </p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <Field
            label={t('new_password')}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            hint={t('password_hint')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {state === 'error' && (
            <p role="alert" className="text-sm text-red-300">
              {t('auth_error')}
            </p>
          )}
          <Button type="submit" className="w-full">
            {t('save_password')}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
