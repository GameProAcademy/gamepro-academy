/**
 * Sign-in, sign-up and password = GamePro ID (owner decision, 2026-12-19): one account and one
 * password for every GamePro product, and the GamePro ID is the only way to sign in or create an
 * account. These pages only hand over to id.gamepro.gg (Supabase Custom OIDC Provider
 * `custom:gamepro`). On https://gamepro.academy the hand-over is automatic; anywhere else (local,
 * preview, E2E) the button is shown instead, so a test build never jumps to production by itself.
 */
import { useEffect, useRef } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth';
import { AuthAlert, AuthButton, AuthLayout } from '../components/auth/AuthKit';
import {
  GAMEPRO_ID_ISSUER,
  readCallbackOutcome,
  signingOut,
  startGameProIdSignIn,
} from '../lib/gameproId';

/** Only same-site relative paths are allowed as post-login redirects (no open redirect). */
export function safeNext(value: string | null): string {
  return value && /^\/(?!\/)[\w\-/?=&.%]*$/.test(value) ? value : '/';
}

const k = (key: string) => `cs2auth.${key}`;
const onRealSite = () =>
  typeof window !== 'undefined' && window.location.origin === 'https://gamepro.academy';

function GameProIdButton({ next, register }: { next: string; register?: boolean }) {
  const { t } = useTranslation();
  return (
    <AuthButton
      className="w-full"
      data-gamepro-id-login
      onClick={() => void startGameProIdSignIn(next, false, register)}
    >
      {/* Ícone GamePro todo preto, para contrastar com o botão verde. */}
      <img
        src="/gamepro-icon.png"
        alt=""
        data-gamepro-icon
        className="mr-2 inline size-5 align-[-4px] brightness-0"
      />
      {t(k('login_gameproId'))}
    </AuthButton>
  );
}

/** Sends the browser to the GamePro ID once (never twice, never after a failed attempt). */
function useHandOver(enabled: boolean, next: string, register = false) {
  const tried = useRef(false);
  useEffect(() => {
    if (!enabled || tried.current) return;
    tried.current = true;
    void startGameProIdSignIn(next, false, register);
  }, [enabled, next, register]);
}

export function LoginPage() {
  const { t } = useTranslation();
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const back = params.get('gp');
  const failed =
    back !== null && readCallbackOutcome(window.location.search, window.location.hash) === 'error';
  // Coming back from the GamePro ID without a session (refused, cancelled): no automatic loop.
  const auto =
    !loading && !session && back === null && onRealSite() && !signingOut(window.sessionStorage);
  useHandOver(auto, next);

  if (loading) return null;
  if (session) return <Navigate to={next} replace />;
  return (
    <AuthLayout legalLinks title={t(k('login_title'))} subtitle={t(k('login_gameproOnly'))}>
      <div className="space-y-4">
        {failed || (back !== null && !session && !loading) ? (
          <AuthAlert>{t(k('login_gameproFailed'))}</AuthAlert>
        ) : null}
        <GameProIdButton next={next} />
      </div>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { t } = useTranslation();
  const { session } = useAuth();
  useHandOver(!session && onRealSite(), '/', true);
  if (session) return <Navigate to="/" replace />;
  return (
    <AuthLayout legalLinks title={t(k('register_title'))} subtitle={t(k('login_gameproOnly'))}>
      <GameProIdButton next="/" register />
    </AuthLayout>
  );
}

/** Kept for existing links/e-mails that still point to /signup. */
export function SignupPage() {
  return <Navigate to="/register" replace />;
}

/** The password is the GamePro ID password: reset happens there (old e-mail links land there too). */
function PasswordAtGameProId() {
  const { t } = useTranslation();
  const url = new URL('/account/password/forgot', GAMEPRO_ID_ISSUER).toString();
  useEffect(() => {
    if (onRealSite()) window.location.replace(url);
  }, [url]);
  return (
    <AuthLayout title={t(k('login_forgotTitle'))} subtitle={t(k('login_gameproOnly'))}>
      <a
        className="font-medium text-lime-brand hover:underline"
        href={url}
        data-gamepro-id-password
      >
        {t(k('login_gameproPassword'))}
      </a>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  return <PasswordAtGameProId />;
}

export function ResetPasswordPage() {
  return <PasswordAtGameProId />;
}
