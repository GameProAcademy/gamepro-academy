import { expect, test } from '@playwright/test';

/**
 * Requires a pre-confirmed test account (GitHub secrets E2E_STUDENT_EMAIL / E2E_STUDENT_PASSWORD).
 * Sign-up confirmation and password recovery need a real inbox: see docs/qa/AUTH_TEST_PLAN.md.
 */
const email = process.env.E2E_STUDENT_EMAIL;
const password = process.env.E2E_STUDENT_PASSWORD;

test.describe('student account', () => {
  test.skip(!email || !password, 'E2E_STUDENT_EMAIL/PASSWORD not configured');

  test('login, session persists across reload, logout', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill(email ?? '');
    await page.locator('#password').fill(password ?? '');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await expect(page.getByRole('link', { name: /perfil|profile/i })).toBeVisible();
    await page.getByRole('button', { name: /sair|sign out|cerrar|déconnecter|terminar/i }).click();
    await expect(page.getByRole('link', { name: /entrar|sign in/i })).toBeVisible();
  });

  test('non-staff account cannot use the admin panel', async ({ page }) => {
    await page.goto('/login?next=/admin');
    await page.locator('#email').fill(email ?? '');
    await page.locator('#password').fill(password ?? '');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText('Você não tem acesso à administração.')).toBeVisible();
  });

  test('API refuses admin operations for a student token (server-side RBAC)', async ({
    page,
    request,
  }) => {
    await page.goto('/login');
    await page.locator('#email').fill(email ?? '');
    await page.locator('#password').fill(password ?? '');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/$/);
    const token = await page.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
      return k
        ? (JSON.parse(localStorage.getItem(k) ?? '{}') as { access_token?: string }).access_token
        : '';
    });
    expect(token).toBeTruthy();
    const api = process.env.E2E_API_URL ?? 'https://academy-api-production-cf432d8f.up.railway.app';
    const h = { authorization: `Bearer ${token}` };
    expect((await request.get(`${api}/v1/admin/courses`, { headers: h })).status()).toBe(403);
    expect((await request.get(`${api}/v1/admin/stats`, { headers: h })).status()).toBe(403);
    const create = await request.post(`${api}/v1/admin/courses`, {
      headers: h,
      data: { slug: 'nao-deveria-existir', translations: { 'pt-BR': { title: 'x' } } },
    });
    expect(create.status()).toBe(403);
    const upload = await request.post(`${api}/v1/admin/uploads`, {
      headers: h,
      data: { kind: 'pdf', contentType: 'application/pdf', size: 10 },
    });
    expect(upload.status()).toBe(403);
    expect((await request.post(`${api}/v1/admin/storage/selftest`, { headers: h })).status()).toBe(
      403,
    );
  });

  test('library, course page and lesson player (progress persists)', async ({ page, isMobile }) => {
    await page.goto('/login');
    await page.locator('#email').fill(email ?? '');
    await page.locator('#password').fill(password ?? '');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('[data-library-hero] h1')).toBeVisible();

    // Open a course from Explore and start/continue it.
    await page.goto('/courses');
    await page.locator('[data-course-card]').first().click();
    const cta = page.locator('[data-course-hero] [data-course-cta]');
    await expect(cta).toBeVisible();
    await cta.click();
    await expect(page).toHaveURL(/\/learn\/[^/]+\/[0-9a-f-]{36}$/);
    const lessonUrl = page.url();

    // Curriculum: sidebar on desktop, drawer on mobile; current lesson is marked.
    if (isMobile) {
      await page.locator('[data-open-curriculum]').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('[role="dialog"] [aria-current="page"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } else {
      await expect(page.locator('[data-player-sidebar] [aria-current="page"]')).toBeVisible();
    }

    // Completing a lesson persists across a reload (server-side progress).
    const mark = page.locator('[data-mark-complete]');
    if ((await mark.count()) > 0 && (await mark.isEnabled())) {
      await mark.click();
      await expect(page.getByRole('status').filter({ hasText: /!/ })).toBeVisible();
      await page.goto(lessonUrl);
      await expect(page.locator('[data-mark-complete]')).toBeDisabled();
    }

    // The course now appears in "My courses" with a real state.
    await page.goto('/my-courses');
    await expect(page.locator('[data-course-card] [data-course-state]').first()).toBeVisible();
  });

  test('downloads API refuses lessons the student cannot access', async ({ page, request }) => {
    // Owner decision 2026-12-16: this suite runs before Railway deploys the commit under test, so
    // these checks are skipped only while the live API does not expose the downloads routes yet
    // (an unknown route also answers 404). Re-enabled unconditionally after the deploy.
    const live =
      process.env.E2E_API_URL ?? 'https://academy-api-production-cf432d8f.up.railway.app';
    const probe = await request.get(
      `${live}/v1/attachments/00000000-0000-4000-8000-000000000000/url`,
    );
    test.skip(probe.status() !== 401, 'downloads routes not deployed on the live API yet');
    await page.goto('/login');
    await page.locator('#email').fill(email ?? '');
    await page.locator('#password').fill(password ?? '');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/$/);
    const token = await page.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
      return k
        ? (JSON.parse(localStorage.getItem(k) ?? '{}') as { access_token?: string }).access_token
        : '';
    });
    const api = process.env.E2E_API_URL ?? 'https://academy-api-production-cf432d8f.up.railway.app';
    const h = { authorization: `Bearer ${token}` };
    const fake = '00000000-0000-4000-8000-000000000000';
    expect(
      (
        await request.get(`${api}/v1/lessons/${fake}/attachments?locale=pt-BR`, { headers: h })
      ).status(),
    ).toBe(404);
    expect((await request.get(`${api}/v1/attachments/${fake}/url`, { headers: h })).status()).toBe(
      404,
    );
    expect((await request.get(`${api}/v1/attachments/${fake}/url`)).status()).toBe(401);
    expect(
      (await request.get(`${api}/v1/admin/lessons/${fake}/attachments`, { headers: h })).status(),
    ).toBe(403);
  });
});
