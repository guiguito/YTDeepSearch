import { defineConfig, devices } from '@playwright/test';

// The built UI against an in-memory backend. The real backend is covered by `npm run test:native`.
export default defineConfig({
  testDir: 'e2e/ui',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 1280, height: 860 }, locale: 'en-US', trace: 'retain-on-failure' },
  // Tauri uses WebKit on macOS and Linux, and Chromium on Windows.
  projects: [
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 860 } } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: { command: 'node e2e/ui/serve.mjs', port: 4173, reuseExistingServer: !process.env.CI },
});
