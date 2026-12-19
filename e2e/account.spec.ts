import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Requires a pre-confirmed test account (GitHub secrets E2E_STUDENT_EMAIL / E2E_STUDENT_PASSWORD).
 * Sign-up confirmation and password recovery need a real inbox: see docs/qa/AUTH_TEST_PLAN.md.
 */
const email = process.env.E2E_STUDENT_EMAIL;
const password = process.env.E2E_STUDENT_PASSWORD;
const supabaseUrl = process.env.VITE_SUPABASE_URL ?? 'https://yojkjzrcjmhrzqsfpkwp.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';

/**
 * Signs the test student in. Since 2026-12-19 the site has no local password form (GamePro ID is
 * the only way in), so the E2E build gets its session straight from Supabase Auth and stores it
 * where supabase-js keeps it; everything after that is the real app.
 */
async function signIn(page: Page, request: APIRequestContext, to = '/') {
  const res = await request.post(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    headers: { apikey: supabaseKey, 'content-type': 'application/json' },
    data: { email, password },
  });
  expect(res.ok()).toBeTruthy();
  const session = await res.json();
  const ref = new URL(supabaseUrl).hostname.split('.')[0];
  await page.goto('/courses');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    `sb-${ref}-auth-token`,
    JSON.stringify(session),
  ] as const);
  await page.goto(to);
}

test.describe('student account', () => {
  test.skip(!email || !password, 'E2E_STUDENT_EMAIL/PASSWORD not configured');

  test('session persists across reload; sign-out ends it here and goes to the GamePro ID', async ({
    page,
    request,
  }) => {
    await signIn(page, request);
    await page.reload();
    await expect(page.getByRole('link', { name: /perfil|profile/i })).toBeVisible();
    await page.route('https://id.gamepro.gg/**', (route) =>
      route.fulfill({ status: 200, body: 'ok' }),
    );
    await page.getByRole('button', { name: /sair|sign out|cerrar|déconnecter|terminar/i }).click();
    await expect(page).toHaveURL(/^https:\/\/id\.gamepro\.gg\/oauth\/logout\?client_id=academy/);
  });

  test('non-staff account cannot use the admin panel', async ({ page, request }) => {
    await signIn(page, request, '/admin');
    await expect(page.getByText('Você não tem acesso à administração.')).toBeVisible();
  });

  test('API refuses admin operations for a student token (server-side RBAC)', async ({
    page,
    request,
  }) => {
    await signIn(page, request);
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
    // Students module: list, export (IPs/e-mails) and account changes are admin-only.
    expect((await request.get(`${api}/v1/admin/students`, { headers: h })).status()).toBe(403);
    expect(
      (await request.get(`${api}/v1/admin/students/export.csv`, { headers: h })).status(),
    ).toBe(403);
    expect(
      (
        await request.post(`${api}/v1/admin/students`, {
          headers: h,
          data: { email: 'nao-deveria@example.invalid', display_name: 'x' },
        })
      ).status(),
    ).toBe(403);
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

  test('library, course page and lesson player (progress persists)', async ({
    page,
    request,
    isMobile,
  }) => {
    await signIn(page, request);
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
    await signIn(page, request);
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
