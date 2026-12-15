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
});
