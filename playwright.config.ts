import { defineConfig } from '@playwright/test';
// Uses the installed Edge, so no browser download is needed.
// Every test runs unseen, four at a time, spread across files. The frame-time tests compare a busy
// table with a blank page timed in the same browser, so they hold up under the same load.
export default defineConfig({
  testDir: 'tests', testMatch: '*.e2e.ts', fullyParallel: true, workers: 4, timeout: 60000,
  use: { channel: 'msedge', headless: true, baseURL: 'http://localhost:5199', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
});
