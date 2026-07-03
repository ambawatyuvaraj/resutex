import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['line']],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Isolated test database so E2E never touches the user's dev data.
    // RESUTEX_E2E_ALL_ADMIN makes every signup an admin so admin-gated flows are
    // testable; per-user isolation (by user id) is unaffected.
    command: 'DATABASE_FILE=$PWD/.e2e-test.db RESUTEX_E2E_ALL_ADMIN=1 npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
