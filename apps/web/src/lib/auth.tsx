import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isLocale, type Locale } from '@gamepro/shared';
import i18n, { storeLocale } from '../i18n';
import { supabase } from './supabase';
import { gameproLogoutUrl, markSigningOut } from './gameproId';

interface AuthState {
  session: Session | null;
  loading: boolean;
  /** UI hint only. Every privileged action is re-authorized by the API. */
  roles: string[];
  isStaff: boolean;
  /** True while the signed-in user's roles are still being fetched (avoid a false "no access"). */
  rolesLoading: boolean;
  emailVerified: boolean;
  signOut: () => Promise<void>;
  setLocale: (locale: Locale) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [roleState, setRoleState] = useState<{ userId: string; roles: string[] } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!supabase || !userId) return;
    void supabase
      .from('user_roles')
      .select('role_key')
      .then(({ data }) =>
        setRoleState({ userId, roles: (data ?? []).map((r: { role_key: string }) => r.role_key) }),
      );
    void supabase
      .from('profiles')
      .select('preferred_locale')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        const loc = (data as { preferred_locale?: string } | null)?.preferred_locale;
        if (isLocale(loc) && loc !== i18n.language) {
          storeLocale(loc);
          void i18n.changeLanguage(loc);
        }
      });
  }, [userId]);

  const roles = useMemo(
    () => (roleState && roleState.userId === userId ? roleState.roles : []),
    [roleState, userId],
  );

  const value = useMemo<AuthState>(
    () => ({
      session,
      loading,
      roles,
      isStaff: roles.some((r) => r === 'admin' || r === 'editor' || r === 'instructor'),
      rolesLoading: Boolean(userId) && roleState?.userId !== userId,
      emailVerified: Boolean(session?.user.email_confirmed_at),
      // Sign out here and then at the GamePro ID, which signs the person out of every product.
      signOut: async () => {
        // Ending the local session sends protected pages to /login; the mark keeps /login from
        // starting a GamePro ID sign-in before the global sign-out (signed out and back in).
        markSigningOut(window.sessionStorage);
        await supabase?.auth.signOut();
        window.location.assign(gameproLogoutUrl());
        // The page is leaving: callers never navigate anywhere else in the meantime.
        return new Promise<void>(() => undefined);
      },
      setLocale: async (locale) => {
        storeLocale(locale);
        await i18n.changeLanguage(locale);
        if (supabase && userId) {
          await supabase.from('profiles').update({ preferred_locale: locale }).eq('id', userId);
        }
      },
    }),
    [session, loading, roles, roleState, userId],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
