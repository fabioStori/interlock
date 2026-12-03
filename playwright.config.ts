import { defineConfig } from '@playwright/test';
// Uses the installed Edge, so no browser download is needed. Headed, so frame times use the real GPU.
export default defineConfig({
  testDir: 'tests', testMatch: '*.e2e.ts', workers: 1, timeout: 60000,
  use: { channel: 'msedge', headless: false, baseURL: 'http://localhost:5199', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
});
