import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

// Only TEST_DATABASE_URL is taken from backend/.env (or the environment): the other local
// settings, such as the development database, must not leak into the tests.
const dotenv: Record<string, string> = {};
config({ path: '.env', quiet: true, processEnv: dotenv });
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? dotenv.TEST_DATABASE_URL ?? '';
// Read by src/test/global-setup.ts, which runs in this process.
if (testDatabaseUrl) process.env.TEST_DATABASE_URL = testDatabaseUrl;

const baseEnv = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  PSEUDONYM_SECRET: 'test-secret-for-pseudonyms-only',
  PASSWORD_PEPPER: 'test-pepper-for-passwords-only-0123456789',
  JWT_SECRET: 'test-secret-for-jwt-signatures-only-0123456789',
  STRIPE_SECRET_KEY: 'sk_test_fake_key_for_tests_only',
  STRIPE_WEBHOOK_SECRET: 'whsec_fake_secret_for_tests_only',
  SIMULATOR_KEY: 'test-key-for-the-traffic-simulator-0123456789',
};

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
          exclude: ['src/**/*.int.test.ts'],
          env: {
            ...baseEnv,
            // Unit tests never use the database; this URL is never connected to.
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
          env: { ...baseEnv, DATABASE_URL: testDatabaseUrl, TEST_DATABASE_URL: testDatabaseUrl },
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
