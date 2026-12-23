import { defineConfig, devices } from '@playwright/test';

/** Retakes the README's pictures: `npm run shots`. Made-up videos and figures, no network. */
export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  reporter: 'list',
  use: { ...devices['Desktop Safari'], baseURL: 'http://127.0.0.1:4173', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, locale: 'en-US' },
  webServer: { command: 'node e2e/ui/serve.mjs', cwd: '../..', port: 4173, reuseExistingServer: true },
});
