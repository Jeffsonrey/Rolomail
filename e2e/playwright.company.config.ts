import { defineConfig, devices } from '@playwright/test';

// Isolated ports and a Testcontainers database: never reuse a running development backend.
export default defineConfig({
  testDir: './integration',
  outputDir: 'test-results/company-integration',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/company-integration', open: 'never' }]],
  use: { baseURL: 'http://localhost:4300', trace: 'on-first-retry', screenshot: 'only-on-failure' },
  projects: [
    { name: 'Desktop Chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'Mobile Safari', use: { ...devices['iPhone 12'] } },
  ],
  webServer: [
    { command: 'node scripts/start-company-api.mjs', url: 'http://127.0.0.1:8181/actuator/health', timeout: 180_000, reuseExistingServer: false },
    { command: 'npm exec -- ng serve --host 127.0.0.1 --port 4300 --proxy-config proxy.conf.company-e2e.json',
      cwd: '../frontend', url: 'http://localhost:4300', timeout: 120_000, reuseExistingServer: false },
  ],
});
