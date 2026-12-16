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

test('explore: real catalogue, search and filters live in the URL', async ({ page }) => {
  await page.goto('/courses');
  const cards = page.locator('[data-course-card]');
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  expect(total).toBeGreaterThan(1);
  const firstTitle = (await cards.first().locator('h3').innerText()).trim();
  await page.getByRole('searchbox').fill(firstTitle.slice(0, 12));
  await expect(page).toHaveURL(/[?&]q=/);
  expect(await cards.count()).toBeLessThanOrEqual(total);
  await page.getByRole('searchbox').fill('zzzz-nada-encontrado-zzzz');
  await expect(cards).toHaveCount(0);
  await page.getByRole('button', { name: /limpar filtros|clear filters|limpiar|effacer/i }).click();
  await expect(cards).toHaveCount(total);
});

test('course page: hero, tabs and a locked curriculum for visitors', async ({ page }) => {
  await page.goto('/courses');
  await page.locator('[data-course-card]').first().click();
  await expect(page.locator('[data-course-hero] h1')).toBeVisible();
  const tabs = page.getByRole('tab');
  expect(await tabs.count()).toBeGreaterThanOrEqual(2);
  await tabs.nth(1).click();
  const modules = page.locator('[data-curriculum="page"] [data-module]');
  await expect(modules.first()).toBeVisible();
  const toggle = modules.first().getByRole('button').first();
  const expanded = await toggle.getAttribute('aria-expanded');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', expanded === 'true' ? 'false' : 'true');
  // Visitors see the syllabus but cannot open lessons.
  await expect(page.locator('[data-curriculum="page"] a[href^="/learn/"]')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: /entrar|sign in|iniciar sesión|connexion/i }).first(),
  ).toBeVisible();
});

test('home: learning-track rails scroll with arrows and cards open the lesson', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  const rail = page.locator('[data-home-blocks] [data-rail]').first();
  await expect(rail).toBeVisible();
  const card = rail.locator('[data-course-card]').first();
  await expect(card).toHaveAttribute('href', /^\/learn\//);
  // Layout: 4 whole cards on desktop, 3 on tablet, 2 on phones; equal heights; arrows beside
  // the cards (in their own gutters), never on top of them.
  const layout = await rail.evaluate((r) => {
    const rect = (sel: string) => r.querySelector(sel)?.getBoundingClientRect() ?? new DOMRect();
    const box = rect('[id^="rail-"]');
    const items = Array.from(r.querySelectorAll<HTMLElement>('.rail-item')).map((i) =>
      i.getBoundingClientRect(),
    );
    const prev = rect('[data-rail-prev]');
    const next = rect('[data-rail-next]');
    const whole = items.filter((i) => i.left >= box.left - 1 && i.right <= box.right + 1).length;
    const heights = new Set(items.map((i) => Math.round(i.height)));
    return {
      width: window.innerWidth,
      count: items.length,
      whole,
      heights: heights.size,
      arrowsOutside: prev.right <= box.left + 1 && next.left >= box.right - 1,
    };
  });
  const perView = layout.width >= 1024 ? 4 : layout.width >= 640 ? 3 : 2;
  expect(layout.whole).toBe(Math.min(perView, layout.count));
  expect(layout.heights).toBe(1);
  expect(layout.arrowsOutside).toBe(true);
  if (!isMobile) {
    // Find a rail that overflows; its "previous" arrow starts disabled (first card).
    const rails = page.locator('[data-home-blocks] [data-rail]');
    for (let i = 0; i < (await rails.count()); i++) {
      const r = rails.nth(i);
      const next = r.locator('[data-rail-next]');
      if (await next.isEnabled()) {
        await expect(r.locator('[data-rail-prev]')).toBeDisabled();
        await next.click();
        await expect(r.locator('[data-rail-prev]')).toBeEnabled();
        break;
      }
    }
  }
  // Visitors are sent to sign in before the lesson.
  await card.click();
  await expect(page).toHaveURL(/\/login\?next=/);
});

test('my courses requires a session', async ({ page }) => {
  await page.goto('/my-courses');
  await expect(page).toHaveURL(/\/login\?next=/);
});

for (const width of [1920, 1440, 1366, 1024, 768, 430, 390, 360]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const paths = ['/', '/courses', '/login', '/register', '/reset-password'];
    await page.goto('/courses');
    const href = await page
      .locator('[data-course-card]')
      .first()
      .getAttribute('href', { timeout: 10_000 })
      .catch(() => null);
    if (href) paths.push(href);
    for (const path of paths) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} @ ${width}`).toBeLessThanOrEqual(0);
    }
  });
}
