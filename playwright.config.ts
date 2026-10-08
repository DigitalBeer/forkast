import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';

// E2E settings (TEST_USER_EMAIL / TEST_USER_PASSWORD and the Supabase URL +
// anon key) come from .env. The dev server started below inherits them.
//
// WARNING: these tests sign in as a real user and create/delete data
// (meal plans, meal history). Point .env at a separate test Supabase
// project, not the one your family uses.
loadEnv({ path: '.env' });

export default defineConfig({
  globalSetup: require.resolve('./e2e/global.setup'),
  testDir: './e2e',
  timeout: 60 * 1000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: false, // Disabled: tests share a single authenticated user session
  workers: 3, // Limit workers to avoid Supabase auth API rate limits (429)
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3001',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- -p 3001',
    port: 3001,
    timeout: 120 * 1000,
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.chromium.json' },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], storageState: 'e2e/.auth/user.firefox.json' },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], storageState: 'e2e/.auth/user.webkit.json' },
    },
  ],
});
