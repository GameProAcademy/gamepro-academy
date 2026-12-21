import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from '../i18n';
import { PassRequired, passFromSnapshot, subscribeUrl } from './GameProPass';

describe('GamePro Pass snapshot', () => {
  it('active only with academy:all_access active or in grace', () => {
    expect(
      passFromSnapshot({
        entitlements: [
          { app: 'academy', entitlement: 'all_access', status: 'active' },
          { app: 'cs2pro', entitlement: 'all_access', status: 'active' },
        ],
      }),
    ).toEqual({ active: true, status: 'active', apps: ['academy', 'cs2pro'], billing: null });
    expect(
      passFromSnapshot({
        entitlements: [{ app: 'academy', entitlement: 'all_access', status: 'grace' }],
      }).status,
    ).toBe('grace');
    expect(
      passFromSnapshot({
        entitlements: [{ app: 'cs2pro', entitlement: 'all_access', status: 'active' }],
      }).active,
    ).toBe(false);
    expect(passFromSnapshot({ entitlements: [] }).active).toBe(false);
    expect(passFromSnapshot(null).status).toBe('none');
  });

  it('blocked screen links to the GamePro ID subscription page', () => {
    render(<PassRequired />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe(subscribeUrl(i18n.language));
    expect(link.getAttribute('href')).toMatch(
      /^https:\/\/id\.gamepro\.gg\/account\/subscription\?lang=/,
    );
  });
});
