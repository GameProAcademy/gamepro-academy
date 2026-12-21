import { lazy, type ComponentType } from 'react';

const KEY = 'gp.academy.chunk-reload';

/**
 * After a new deploy the files of the previous build are gone, so a tab opened before it fails to
 * load the code of the next page it visits. Without this the whole app unmounts (blank screen,
 * dead buttons). On such a failure the page reloads once to pick up the new build; a second
 * failure within a minute is rethrown so the error boundary shows a message instead of looping.
 */
export function reloadOnceForNewBuild(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- same constraint as React.lazy
export function lazyPage<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(() =>
    factory().catch((err: unknown) => {
      if (reloadOnceForNewBuild()) return new Promise<{ default: T }>(() => undefined);
      throw err;
    }),
  );
}
