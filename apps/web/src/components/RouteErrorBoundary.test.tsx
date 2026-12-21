import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '../i18n';
import { RouteErrorBoundary } from './RouteErrorBoundary';

function Boom(): never {
  throw new Error('chunk failed');
}

describe('RouteErrorBoundary', () => {
  it('shows a reload message instead of unmounting the app, and recovers on navigation', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/learn/x">
        <Boom />
      </RouteErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: /recarregar|reload/i })).toBeTruthy();
    rerender(
      <RouteErrorBoundary resetKey="/">
        <p>home</p>
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('home')).toBeTruthy();
    spy.mockRestore();
  });
});
