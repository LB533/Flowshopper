// Prisma CLI configuration (generate, migrate).
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Not needed by `prisma generate`, which runs at image build time without a database.
    url: process.env.DATABASE_URL ?? '',
  },
});
