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
    await page.getByLabel(/e-mail|email/i).fill(email ?? '');
    await page.getByLabel(/senha|password/i).fill(password ?? '');
    await page.locator('form').getByRole('button').click();
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await expect(page.getByRole('link', { name: /perfil|profile/i })).toBeVisible();
    await page.getByRole('button', { name: /sair|sign out|cerrar|déconnecter|terminar/i }).click();
    await expect(page.getByRole('link', { name: /entrar|sign in/i })).toBeVisible();
  });

  test('non-staff account cannot use the admin panel', async ({ page }) => {
    await page.goto('/login?next=/admin');
    await page.getByLabel(/e-mail|email/i).fill(email ?? '');
    await page.getByLabel(/senha|password/i).fill(password ?? '');
    await page.locator('form').getByRole('button').click();
    await expect(page.getByText('Você não tem acesso à administração.')).toBeVisible();
  });

  test('API refuses admin operations for a student token (server-side RBAC)', async ({
    page,
    request,
  }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail|email/i).fill(email ?? '');
    await page.getByLabel(/senha|password/i).fill(password ?? '');
    await page.locator('form').getByRole('button').click();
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
});
