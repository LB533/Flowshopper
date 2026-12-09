import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

// Unit tests of components and logic (*.test.ts, *.test.tsx). Pages are tested with Playwright
// (e2e/), because Vitest cannot render async Server Components.
export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./vitest.setup.ts'],
    // The logic (*.ts) is what the unit tests cover; the components and the pages are covered by
    // the end-to-end tests (#29). Under 60 %, `npm run coverage` fails, and so does the CI.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts'],
      thresholds: { lines: 60, functions: 60, branches: 60, statements: 60 },
    },
  },
});
