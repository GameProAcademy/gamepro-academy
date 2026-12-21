import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { db } from '../lib/supabase';
import { GAMEPRO_ID_ISSUER } from '../lib/gameproId';

/** Snapshot of GamePro Core access rights kept here (`entitlements.update`). Core is the source of truth. */
export type BillingNoticeKind = 'payment_declined' | 'grace' | 'past_due' | 'dispute';
const NOTICE_KINDS: BillingNoticeKind[] = ['payment_declined', 'grace', 'past_due', 'dispute'];

export interface PassAccess {
  active: boolean;
  status: 'active' | 'grace' | 'none';
  apps: string[];
  /** Billing problem that needs the person's action, as decided by the GamePro Core (or null). */
  billing: { kind: BillingNoticeKind; graceUntil: string | null } | null;
}

export function passFromSnapshot(raw: unknown): PassAccess {
  const ents = Array.isArray((raw as { entitlements?: unknown } | null)?.entitlements)
    ? ((raw as { entitlements: unknown[] }).entitlements as {
        app?: unknown;
        entitlement?: unknown;
        status?: unknown;
      }[])
    : [];
  const academy = ents.find((e) => e.app === 'academy' && e.entitlement === 'all_access');
  const status =
    academy?.status === 'active' ? 'active' : academy?.status === 'grace' ? 'grace' : 'none';
  const b = (raw as { billing?: { kind?: unknown; grace_until?: unknown } | null } | null)?.billing;
  const kind = NOTICE_KINDS.find((k) => k === b?.kind) ?? null;
  return {
    active: status !== 'none',
    status,
    apps: [...new Set(ents.map((e) => String(e.app ?? '')).filter(Boolean))],
    billing: kind
      ? { kind, graceUntil: typeof b?.grace_until === 'string' ? b.grace_until : null }
      : null,
  };
}

export function usePass(userId: string | undefined) {
  return useQuery({
    queryKey: ['gamepro-pass', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await db().rpc('my_gamepro_access');
      if (error) throw error;
      return passFromSnapshot(data);
    },
  });
}

export function subscribeUrl(lang: string): string {
  return `${GAMEPRO_ID_ISSUER}/account/subscription?lang=${encodeURIComponent(lang)}`;
}

const APP_NAME: Record<string, string> = {
  cs2pro: 'CS2 INSIGHTS',
  academy: 'Academy',
  community: 'Lobby',
};

/** "Seu Passe" on the profile. */
export function PassCard({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const pass = usePass(userId);
  const p = pass.data;
  return (
    <div
      data-pass-card
      className="rounded-[var(--radius-card)] border border-line bg-graphite/80 p-5"
    >
      <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-lime-brand">
        <Crown className="h-4 w-4" aria-hidden="true" /> {t('pass_title')}
      </div>
      <p className="mt-3 font-display text-xl font-bold" data-pass-status={p?.status ?? 'loading'}>
        {pass.isLoading
          ? t('loading')
          : p?.status === 'active'
            ? t('pass_active')
            : p?.status === 'grace'
              ? t('pass_grace')
              : t('pass_none')}
      </p>
      {p?.active && p.apps.length ? (
        <p className="mt-2 text-sm text-muted-fg">
          {t('pass_includes')}: {p.apps.map((a) => APP_NAME[a] ?? a).join(', ')}
        </p>
      ) : null}
      <a
        href={subscribeUrl(i18n.language)}
        className="mt-4 inline-flex min-h-10 items-center rounded-md border border-line px-4 text-sm font-semibold hover:border-lime-brand hover:text-lime-brand"
      >
        {p?.active ? t('pass_manage') : t('pass_subscribe')}
      </a>
    </div>
  );
}

/** Full-screen notice when the Academy requires the Pass (access_mode 'gamepro') and the person has none. */
export function PassRequired({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const body = (
    <>
      <p className="font-semibold text-lime-brand">{t('pass_required_title')}</p>
      <p className="mt-1 text-sm text-muted-fg">{t('pass_required_body')}</p>
      <a
        href={subscribeUrl(i18n.language)}
        data-pass-subscribe
        className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-lime-brand px-5 font-semibold text-ink hover:brightness-110"
      >
        {t('pass_subscribe')}
      </a>
    </>
  );
  return compact ? (
    <div role="status">{body}</div>
  ) : (
    <div
      role="status"
      className="mx-auto max-w-lg rounded-[var(--radius-card)] border border-line bg-graphite/80 p-6 text-center"
    >
      {body}
    </div>
  );
}
