// Helpers for the integration tests (*.int.test.ts), which run against the db-test service.
import { createPrismaClient } from '../lib/db.js';

export const testPrisma = createPrismaClient(process.env.DATABASE_URL ?? '');

/** Empties every table, so each test starts from a blank database. */
export async function resetDatabase(): Promise<void> {
  const tables = await testPrisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  // Table names cannot be query parameters; they come from pg_tables, not from a user.
  // eslint-disable-next-line no-restricted-properties -- see above
  await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}
