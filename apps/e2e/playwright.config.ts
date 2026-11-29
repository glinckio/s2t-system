import { defineConfig, devices } from '@playwright/test';
import { API_URL, WEB_URL, apiEnv, webEnv } from './env';

const CI = Boolean(process.env['CI']);

export default defineConfig({
  testDir: './tests',
  // The full-flow spec is one ordered story sharing a database.
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: WEB_URL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Locally use the installed Chrome (no browser download); CI installs Chromium.
    ...(CI ? {} : { channel: 'chrome' }),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'api',
      // Fresh database every run, then the built API.
      command: 'node scripts/prepare-db.mjs && node ../api/dist/main.js',
      url: `${API_URL}/health`,
      env: apiEnv,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      name: 'web',
      command: 'pnpm --filter @s2t/web exec next build && pnpm --filter @s2t/web exec next start',
      url: WEB_URL,
      env: webEnv,
      timeout: 300_000,
      reuseExistingServer: !CI,
    },
  ],
});
