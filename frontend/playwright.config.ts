import { defineConfig, devices } from '@playwright/test';

// Not 3000 nor 4000, which the Docker `site` and `server` services may already use.
const PORT = 3100;
const MOCK_API_PORT = 4100;

// End-to-end tests (e2e/): every journey runs on desktop, on a phone in portrait and in
// landscape, and on an open foldable phone, with an axe accessibility check. Needs a production
// build made for the mock: `npm run build:e2e` first (the browser's address of the site server,
// NEXT_PUBLIC_API_URL, is written into the build). The store reads a stand-in for the site server (e2e/mock-api), so
// the tests need neither the backend nor its database, and always see the same products.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone-portrait', use: { ...devices['Pixel 7'] } },
    { name: 'phone-landscape', use: { ...devices['Pixel 7 landscape'] } },
    // Open foldable phone, almost square: the foldable image (size of the SPEC mockup).
    { name: 'foldable', use: { ...devices['Pixel 7'], viewport: { width: 673, height: 841 } } },
  ],
  webServer: [
    {
      // The store's origin: the only one the mock lets call with cookies (CORS), like the site
      // server's SITE_ORIGIN.
      command: `node e2e/mock-api/server.mjs ${MOCK_API_PORT} http://localhost:${PORT}`,
      url: `http://localhost:${MOCK_API_PORT}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run start -- --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      // Never reuse a store started by hand: it would read another site server.
      reuseExistingServer: false,
      env: { API_URL: `http://localhost:${MOCK_API_PORT}` },
    },
  ],
});
