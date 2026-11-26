// Prisma CLI configuration (generate, migrate, seed).
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';
import { buildDatabaseUrl } from './src/config/database-url.js';

// Local runs read backend/.env. Variables already set (Docker) win.
config({ path: '.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Built from POSTGRES_* like the server does (see src/config/database-url.ts). Not
    // `env('DATABASE_URL')`: it throws when the variable is missing, and `prisma generate` runs
    // at image build time without any database setting.
    url: buildDatabaseUrl(process.env),
    // Only for `npm run db:check`, which compares the migrations with the schema. Prisma empties
    // this database every time: never point it to a database that holds data.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
