import { defineConfig, devices } from '@playwright/test';
// Runs in the installed Edge, so no browser download is needed for the usual pass.
// Safari's engine is a second project: `npx playwright test --project=safari` (after `npx playwright install webkit`).
// Every test runs unseen, a few at a time, spread across files. The frame-time tests compare a busy
// table with a blank page timed in the same browser, so they hold up under the same load.
export default defineConfig({
  testDir: 'tests', testMatch: '*.e2e.ts', fullyParallel: true, workers: 4, timeout: 60000,
  use: { headless: true, baseURL: 'http://localhost:5199', viewport: { width: 1280, height: 800 } },
  projects: [
    { name: 'edge', use: { channel: 'msedge' } },
    { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
});
