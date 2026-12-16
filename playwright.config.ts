import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';
import * as fs from 'fs';

// Load E2E environment variables in precedence order (highest first; dotenv
// never overwrites keys already present in process.env).
//
// WARNING: these tests sign in as a real user and create/delete data
// (meal plans, meal history). Point .env.e2e or .env.development.local at a
// local/test Supabase project; globalSetup refuses non-local Supabase URLs
// unless ALLOW_REMOTE_E2E=1 is explicitly set.
// Override parallelism with PW_WORKERS if running against isolated users.
for (const envFile of ['.env.e2e', '.env.development.local', '.env.local', '.env']) {
  if (fs.existsSync(envFile)) {
    loadEnv({ path: envFile });
  }
}

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3001';
const parsedWorkers = Number.parseInt(process.env.PW_WORKERS || '1', 10);
const workers = Number.isFinite(parsedWorkers) && parsedWorkers > 0 ? parsedWorkers : 1;

export default defineConfig({
  globalSetup: require.resolve('./e2e/global.setup'),
  testDir: './e2e',
  timeout: 60 * 1000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: false, // Disabled: tests share a single authenticated user session
  workers, // Defaults to 1 to prevent cross-browser/worker races on shared user data
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  ...(process.env.PLAYWRIGHT_BASE_URL
    ? {}
    : {
        webServer: {
          command: 'npm run dev -- -p 3001',
          port: 3001,
          timeout: 120 * 1000,
          reuseExistingServer: true,
        },
      }),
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
