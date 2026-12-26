import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'https://gamepro.academy';

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    // GamePro App invite: already seen today, so it never covers a button in the middle of a step.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(baseURL).origin,
          localStorage: [{ name: 'gp.app.last', value: String(Date.now()) }],
        },
      ],
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // In CI the suite runs against the exact build that will be deployed (vite preview).
  ...(process.env.E2E_LOCAL === '1'
    ? {
        webServer: {
          command: 'pnpm --filter @gamepro/web exec vite preview --port 4173 --strictPort',
          url: 'http://localhost:4173',
          timeout: 60_000,
          reuseExistingServer: false,
        },
      }
    : {}),
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-android', use: { ...devices['Pixel 7'] } },
  ],
});
