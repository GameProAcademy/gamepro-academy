import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CreditCard } from 'lucide-react';
import { GAMEPRO_ID_CLIENT_ID, GAMEPRO_ID_ISSUER } from '../lib/gameproId';
import { usePass, type BillingNoticeKind } from './GameProPass';

/** The popup closes on its own after 5 minutes; it comes back on every navigation, reload or new session. */
export const NOTICE_AUTO_CLOSE_MS = 5 * 60 * 1000;

export function resolvePaymentUrl(lang: string): string {
  const url = new URL('/account/billing/resolve', GAMEPRO_ID_ISSUER);
  url.searchParams.set('client', GAMEPRO_ID_CLIENT_ID);
  url.searchParams.set('lang', lang);
  return url.toString();
}

/**
 * Global payment popup (Missão 3.0). The reason comes only from the GamePro Core snapshot
 * (`my_gamepro_access().billing`); nothing is guessed here. No close button: it blocks the page behind
 * it, closes itself after 5 minutes and shows again on the next page, reload or session while the
 * problem lasts. Clicking the button opens the Stripe Customer Portal through the GamePro ID; access
 * only comes back when the Core confirms the payment.
 */
export function PaymentNotice({ userId }: { userId: string }) {
  const pass = usePass(userId);
  const { pathname } = useLocation();
  const kind = pass.data?.billing?.kind ?? null;
  return kind ? <PaymentNoticeDialog key={pathname} kind={kind} /> : null;
}

export function PaymentNoticeDialog({ kind }: { kind: BillingNoticeKind }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(false), NOTICE_AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
      data-payment-notice={kind}
      onKeyDown={(e) => {
        // No keyboard escape either: the notice can't be dismissed by hand.
        if (e.key === 'Escape') e.preventDefault();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="payment-notice-title"
        aria-describedby="payment-notice-body"
        className="ach-glass relative w-full max-w-md rounded-2xl p-6 text-center sm:p-8"
      >
        <CreditCard className="mx-auto h-10 w-10 text-lime-brand" aria-hidden="true" />
        <h2 id="payment-notice-title" className="mt-4 font-display text-2xl font-bold">
          {t(`billing_notice_${kind}_title`)}
        </h2>
        <p id="payment-notice-body" className="mt-3 text-sm leading-relaxed text-white/80">
          {t(`billing_notice_${kind}_body`)}
        </p>
        <a
          href={resolvePaymentUrl(i18n.language)}
          data-payment-resolve
          autoFocus
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-lime-brand px-5 font-semibold text-ink hover:brightness-110"
        >
          {t('billing_notice_resolve')}
        </a>
      </div>
    </div>
  );
}
