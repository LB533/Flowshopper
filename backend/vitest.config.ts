import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

// TEST_DATABASE_URL comes from the environment or backend/.env.
config({ path: '.env', quiet: true });

const baseEnv = {
  NODE_ENV: 'test',
  PSEUDONYM_SECRET: 'test-secret-for-pseudonyms-only',
};

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.int.test.ts'],
          env: {
            ...baseEnv,
            // Unit tests mock the database; this URL is never connected to.
            DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
          },
        },
      },
      {
        test: {
          // Needs the db-test service: docker compose --profile test up -d db-test
          name: 'integration',
          include: ['src/**/*.int.test.ts'],
          globalSetup: ['src/test/global-setup.ts'],
          // One shared database: files run one after the other.
          fileParallelism: false,
          env: { ...baseEnv, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '' },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/**/*.test.ts', 'src/test/**', 'src/index.ts'],
      thresholds: { lines: 60, functions: 60, branches: 60, statements: 60 },
    },
  },
});
