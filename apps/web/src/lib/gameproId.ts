/**
 * GamePro ID (id.gamepro.gg) — single sign-on for every GamePro product. Supabase Auth talks to it
 * through the Custom OIDC Provider `custom:gamepro`; existing accounts were linked by issuer +
 * subject (never by e-mail).
 */
import type { Provider } from '@supabase/supabase-js';
import { supabase } from './supabase';

export const GAMEPRO_ID_ISSUER = 'https://id.gamepro.gg';
export const GAMEPRO_ID_CLIENT_ID = 'academy';
export const GAMEPRO_ID_PROVIDER = 'custom:gamepro';
export const GAMEPRO_ID_POST_LOGOUT = 'https://gamepro.academy/';

/** RP-initiated logout at the GamePro ID: ends the global session and notifies every product. */
export function gameproLogoutUrl(): string {
  const url = new URL('/oauth/logout', GAMEPRO_ID_ISSUER);
  url.searchParams.set('client_id', GAMEPRO_ID_CLIENT_ID);
  url.searchParams.set('post_logout_redirect_uri', GAMEPRO_ID_POST_LOGOUT);
  return url.toString();
}

const SILENT_MISS = [
  'login_required',
  'interaction_required',
  'consent_required',
  'account_selection_required',
];

/** OAuth result that Supabase put in the URL (query or fragment): ok, silent miss or error. */
export function readCallbackOutcome(search: string, hash: string): 'ok' | 'silent_miss' | 'error' {
  const q = new URLSearchParams(search);
  const f = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const error = q.get('error') ?? f.get('error');
  if (!error) return 'ok';
  const code = q.get('error_code') ?? f.get('error_code') ?? '';
  const description = (q.get('error_description') ?? f.get('error_description') ?? '')
    .toLowerCase()
    .replace(/\s+/g, '_');
  return SILENT_MISS.some((m) => error === m || code === m || description.includes(m))
    ? 'silent_miss'
    : 'error';
}

const SILENT_KEY = 'gp_sso_silent_tried';

/**
 * One silent attempt per tab session (never a redirect loop), and only on the real site: local
 * builds, previews and the E2E run never jump to the production GamePro ID by themselves.
 */
export function silentAttemptAllowed(
  storage: Pick<Storage, 'getItem'> | null,
  origin: string = typeof window === 'undefined' ? '' : window.location.origin,
): boolean {
  if (origin !== 'https://gamepro.academy') return false;
  try {
    return !!storage && storage.getItem(SILENT_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markSilentAttempt(storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(SILENT_KEY, '1');
  } catch {
    // Storage blocked: the attempt is simply not repeated in this page.
  }
}

/** Starts "Entrar com GamePro ID". With `silent`, asks without showing anything (prompt=none). */
export async function startGameProIdSignIn(
  next: string,
  silent = false,
  register = false,
): Promise<boolean> {
  if (!supabase) return false;
  const back = new URL('/login', window.location.origin);
  if (next && next !== '/') back.searchParams.set('next', next);
  back.searchParams.set('gp', silent ? 'silent' : '1');
  if (silent) markSilentAttempt(window.sessionStorage);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: GAMEPRO_ID_PROVIDER as Provider,
    options: {
      redirectTo: back.toString(),
      scopes: 'openid profile email',
      ...(silent
        ? { queryParams: { prompt: 'none' } }
        : register
          ? { queryParams: { gp_mode: 'register' } }
          : {}),
    },
  });
  return !error;
}

const SIGNING_OUT_KEY = 'gp_signing_out';
const SIGNING_OUT_WINDOW_MS = 60_000;

/** Marks a global sign-out in progress: /login must not start a new GamePro ID sign-in meanwhile. */
export function markSigningOut(storage: Pick<Storage, 'setItem'> | null, now = Date.now()): void {
  try {
    storage?.setItem(SIGNING_OUT_KEY, String(now));
  } catch {
    // Storage blocked: the sign-out still leaves the page right away.
  }
}

export function signingOut(storage: Pick<Storage, 'getItem'> | null, now = Date.now()): boolean {
  try {
    const at = Number(storage?.getItem(SIGNING_OUT_KEY) ?? '');
    return Number.isFinite(at) && at > 0 && now - at < SIGNING_OUT_WINDOW_MS;
  } catch {
    return false;
  }
}

const STATE_RETRY_KEY = 'gp_state_retry';

/**
 * Supabase gives about 5 minutes between "Entrar" and the way back. Whoever takes longer at the
 * GamePro ID (FACEIT, creating the account) comes back with `bad_oauth_state` — but is already
 * signed in at the GamePro ID, so one new attempt finishes at once. Once per tab, never a loop.
 */
export function shouldRetryExpiredState(
  search: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
): boolean {
  if (new URLSearchParams(search).get('error_code') !== 'bad_oauth_state') return false;
  try {
    if (!storage || storage.getItem(STATE_RETRY_KEY) === '1') return false;
    storage.setItem(STATE_RETRY_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
