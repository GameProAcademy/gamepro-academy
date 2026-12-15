/* global process, document, URL */
// Renders the app's own <AcademyBrand> (apps/web/src/components/Brand.tsx) to the e-mail logo PNG at 3x.
// Usage: build apps/web, run `vite preview --port 4173`, then `node packages/email/scripts/render-logo.mjs`.
// Playwright browser path: set PW_CHROMIUM or rely on the default install.
import { chromium } from '@playwright/test';
const b = await chromium.launch(
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
);
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
await p.goto('http://localhost:4173/login');
await p.waitForTimeout(1500);
await p.evaluate(() => document.fonts.ready);
// Isolate the real component on a transparent page: no card, no backdrop.
await p.evaluate(() => {
  const el = document.querySelector('[data-academy-brand]');
  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:40px;top:40px;padding:6px;background:transparent;z-index:99999';
  host.appendChild(el);
  document.body.innerHTML = '';
  document.body.appendChild(host);
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  const r = document.createElement('style');
  r.textContent = 'html,body{background:transparent!important}';
  document.head.appendChild(r);
});
await p.locator('[data-academy-brand]').evaluate((e) => e.parentElement.setAttribute('id', 'cap'));
await p.locator('#cap').screenshot({
  path: new URL('../../../apps/web/public/email/gamepro-academy-logo-v2.png', import.meta.url)
    .pathname,
  omitBackground: true,
});
await b.close();
