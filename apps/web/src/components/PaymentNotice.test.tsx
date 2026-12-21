import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import i18n from '../i18n';
import { passFromSnapshot } from './GameProPass';
import { NOTICE_AUTO_CLOSE_MS, PaymentNoticeDialog, resolvePaymentUrl } from './PaymentNotice';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('payment notice (Missão 3.0)', () => {
  it('reason comes only from the Core snapshot; unknown kinds are ignored', () => {
    expect(
      passFromSnapshot({ entitlements: [], billing: { kind: 'past_due' } }).billing?.kind,
    ).toBe('past_due');
    expect(
      passFromSnapshot({ entitlements: [], billing: { kind: 'whatever' } }).billing,
    ).toBeNull();
    expect(passFromSnapshot({ entitlements: [] }).billing).toBeNull();
  });

  it.each(['payment_declined', 'grace', 'past_due', 'dispute'] as const)(
    '%s: title and body in every language, resolve button, no close button',
    async (kind) => {
      for (const lang of ['pt-BR', 'pt-PT', 'en', 'es', 'fr']) {
        await act(() => i18n.changeLanguage(lang));
        const { unmount } = render(<PaymentNoticeDialog kind={kind} />);
        const title = i18n.t(`billing_notice_${kind}_title`);
        expect(title).not.toBe(`billing_notice_${kind}_title`);
        expect(screen.getByRole('alertdialog').textContent).toContain(title);
        expect(screen.getAllByRole('link')).toHaveLength(1);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByRole('link').getAttribute('href')).toBe(resolvePaymentUrl(lang));
        unmount();
      }
    },
  );

  it('closes by itself after 5 minutes', () => {
    vi.useFakeTimers();
    render(<PaymentNoticeDialog kind="grace" />);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(NOTICE_AUTO_CLOSE_MS - 1000);
    });
    expect(screen.queryByRole('alertdialog')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('resolve link goes to the GamePro ID with this client, never to an arbitrary URL', () => {
    expect(resolvePaymentUrl('en')).toBe(
      'https://id.gamepro.gg/account/billing/resolve?client=academy&lang=en',
    );
  });
});
