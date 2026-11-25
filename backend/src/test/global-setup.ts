import { execSync } from 'node:child_process';

/** Applies the migrations to the test database once, before the integration tests. */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Start the test database with ' +
        '`docker compose --profile test up -d db-test` and see backend/.env.example.',
    );
  }
  // The tests empty every table: refuse anything that does not look like a test database.
  if (!/test/i.test(new URL(url).pathname) || url === process.env.DATABASE_URL) {
    throw new Error(
      `Refusing to run integration tests on a non-test database: ${new URL(url).pathname}`,
    );
  }
  try {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
  } catch (error) {
    const output = (error as { stderr?: Buffer }).stderr?.toString().trim() ?? String(error);
    throw new Error(
      `Cannot migrate the test database. Is it running? ` +
        `\`docker compose --profile test up -d db-test\`\n${output}`,
      { cause: error },
    );
  }
}
