// Prisma CLI configuration (generate, migrate, seed).
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';
import { resolveDatabaseUrl } from './src/config/database-url.js';

// Local runs read backend/.env. Variables already set (Docker) win.
config({ path: '.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Not `env('DATABASE_URL')`: it throws when the variable is missing, and `prisma generate`
    // runs at image build time without a database.
    url: resolveDatabaseUrl(
      process.env.DATABASE_URL ?? '',
      process.env.DATABASE_HOST,
      process.env.DATABASE_PORT,
    ),
  },
});
