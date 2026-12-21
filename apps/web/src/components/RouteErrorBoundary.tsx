import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

function Fallback() {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-10">
      <p className="text-white/80">{t('error_generic')}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex min-h-10 items-center rounded-md bg-lime-brand px-4 text-sm font-semibold text-ink hover:brightness-110"
      >
        {t('reload_page')}
      </button>
    </div>
  );
}

/**
 * Keeps a crash inside one page from unmounting the whole app (header and navigation stay usable).
 * Reset by changing `resetKey` (the current path), so navigating away recovers.
 */
export class RouteErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error('[academy] page crashed', error);
  }
  override componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }
  override render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}
