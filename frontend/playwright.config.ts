import { defineConfig, devices } from '@playwright/test';

// Not 3000, which the Docker `site` service may already use.
const PORT = 3100;

// End-to-end tests (e2e/): every journey runs on desktop, on a phone in portrait and in
// landscape, and on an open foldable phone, with an axe accessibility check. Needs a production build: `npm run build` first.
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
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
