import { describe, expect, it } from 'vitest';
import {
  gameproLogoutUrl,
  markSigningOut,
  shouldRetryExpiredState,
  markSilentAttempt,
  signingOut,
  readCallbackOutcome,
  silentAttemptAllowed,
} from './gameproId';

describe('GamePro ID', () => {
  it('global logout goes to id.gamepro.gg with the academy client', () => {
    const u = new URL(gameproLogoutUrl());
    expect(u.origin + u.pathname).toBe('https://id.gamepro.gg/oauth/logout');
    expect(u.searchParams.get('client_id')).toBe('academy');
    expect(u.searchParams.get('post_logout_redirect_uri')).toBe('https://gamepro.academy/');
  });
  it('reads the callback outcome', () => {
    expect(readCallbackOutcome('', '#access_token=x')).toBe('ok');
    expect(readCallbackOutcome('?error=login_required', '')).toBe('silent_miss');
    expect(readCallbackOutcome('', '#error=server_error&error_description=Login+required')).toBe(
      'silent_miss',
    );
    expect(readCallbackOutcome('?error=access_denied', '')).toBe('error');
  });
  it('one silent attempt per tab session', () => {
    const m = new Map<string, string>();
    const s = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    const site = 'https://gamepro.academy';
    expect(silentAttemptAllowed(s, 'http://localhost:4173')).toBe(false);
    expect(silentAttemptAllowed(s, site)).toBe(true);
    markSilentAttempt(s);
    expect(silentAttemptAllowed(s, site)).toBe(false);
    expect(silentAttemptAllowed(null, site)).toBe(false);
  });
});

describe('global sign-out in progress', () => {
  it('blocks a new sign-in for one minute only', () => {
    const m = new Map<string, string>();
    const s = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    expect(signingOut(s, 1_000)).toBe(false);
    markSigningOut(s, 1_000);
    expect(signingOut(s, 30_000)).toBe(true);
    expect(signingOut(s, 62_000)).toBe(false);
  });
});

describe('expired OAuth state', () => {
  it('retries once per tab, only for bad_oauth_state', () => {
    const m = new Map<string, string>();
    const s = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    expect(shouldRetryExpiredState('?error=access_denied', s)).toBe(false);
    expect(shouldRetryExpiredState('?error=invalid_request&error_code=bad_oauth_state', s)).toBe(
      true,
    );
    expect(shouldRetryExpiredState('?error=invalid_request&error_code=bad_oauth_state', s)).toBe(
      false,
    );
  });
});
