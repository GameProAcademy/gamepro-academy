import { expect, test } from '@playwright/test';

/** Account-free checks against the deployed preview. Safe to run anytime. */

const LOCALES = [
  ['Português (Brasil)', 'pt-BR', 'Aprenda CS2'],
  ['English', 'en', 'Learn CS2'],
  ['Español', 'es', 'Aprende CS2'],
  ['Français', 'fr', 'Apprenez CS2'],
  ['Português (Portugal)', 'pt-PT', 'Aprenda CS2 com quem joga ao nível'],
] as const;

const LOCAL = process.env.E2E_LOCAL === '1';

test('home renders; only the pages.dev hostname is kept out of search engines', async ({
  page,
}) => {
  const res = await page.goto('/');
  // Security headers come from Cloudflare Pages `_headers`; the local preview server does not apply them.
  if (!LOCAL) {
    const host = new URL(page.url()).hostname;
    if (host.endsWith('.pages.dev')) expect(res?.headers()['x-robots-tag']).toContain('noindex');
    else expect(res?.headers()['x-robots-tag'] ?? '').not.toContain('noindex');
    expect(res?.headers()['x-frame-options']).toBe('DENY');
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('language selector: five locales, SVG flags, persisted, no mixed language', async ({
  page,
}) => {
  await page.goto('/');
  for (const [label, code, heading] of LOCALES) {
    await page.getByRole('button', { name: /:/ }).first().click();
    const options = page.getByRole('option');
    await expect(options).toHaveCount(5);
    await expect(options.locator('img')).toHaveCount(5);
    await page.getByRole('option', { name: label }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
    expect(await page.evaluate(() => localStorage.getItem('gpa.locale'))).toBe(code);
  }
});

test('protected routes redirect anonymous users to login', async ({ page }) => {
  await page.goto('/learn/qualquer-curso');
  await expect(page).toHaveURL(
    /\/login\?next=%2Flearn%2Fqualquer-curso|\/login\?next=\/learn\/qualquer-curso/,
  );
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login/);
});

test('login with wrong credentials shows a generic error (no account enumeration)', async ({
  page,
}) => {
  await page.goto('/login');
  await page.locator('#email').fill(`nobody-${Date.now()}@example.com`);
  await page.locator('#password').fill('wrong-password-123');
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByRole('alert')).toBeVisible();
});

test('forgot password gives the same answer for any e-mail', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.locator('#email').fill(`nobody-${Date.now()}@example.com`);
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByRole('status')).toBeVisible();
});

test('auth screens follow the CS2 PRO layout and behaviour', async ({ page }) => {
  await page.goto('/signup');
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.locator('[data-auth-layout]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'GamePro Academy' })).toBeVisible();
  // Show/hide only swaps the input type.
  const pw = page.locator('#password');
  await pw.fill('abc');
  await expect(pw).toHaveAttribute('type', 'password');
  await page.locator('button[aria-controls="password"]').click();
  await expect(pw).toHaveAttribute('type', 'text');
  await expect(pw).toHaveValue('abc');
  // Live strength meter + mismatch hint.
  await pw.fill('Abcdef12!x');
  await expect(page.locator('[data-password-level]')).toHaveAttribute(
    'data-password-level',
    'strong',
  );
  await page.locator('#confirm').fill('different');
  await expect(page.locator('[data-password-mismatch]')).toBeVisible();
  // Validation happens before any request.
  await page.locator('#email').fill('not-an-email');
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  // Recovery page without a recovery session shows the invalid-link state.
  await page.goto('/reset-password');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('legal links only on login and register, pointing to gamepro.network', async ({ page }) => {
  for (const path of ['/login', '/register']) {
    await page.goto(path);
    const nav = page.locator('[data-legal-links]');
    await expect(nav).toBeVisible();
    await expect(nav.locator('a[href="https://gamepro.network/privacy"]')).toHaveAttribute(
      'target',
      '_blank',
    );
    await expect(nav.locator('a[href="https://gamepro.network/terms"]')).toHaveAttribute(
      'rel',
      /noopener/,
    );
  }
  for (const path of ['/', '/courses', '/forgot-password', '/reset-password']) {
    await page.goto(path);
    await expect(page.locator('[data-legal-links]')).toHaveCount(0);
  }
});

test('open redirect is ignored after login page', async ({ page }) => {
  await page.goto('/login?next=//evil.example.com');
  await expect(page).toHaveURL(/gamepro-academy|localhost/);
});

for (const width of [1920, 1440, 1366, 1024, 768, 390, 360]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/courses', '/login', '/register', '/reset-password']) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} @ ${width}`).toBeLessThanOrEqual(0);
    }
  });
}
