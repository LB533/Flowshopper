import { z } from 'zod';
import { resolveDatabaseUrl } from './database-url.js';

// Every environment variable read by the server and the seed is declared and validated here.
// Document new variables in README.md § Configuration and in backend/.env.example.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  // Set by docker-compose.yml only: replace the host and port of DATABASE_URL inside Docker.
  DATABASE_HOST: z.string().min(1).optional(),
  DATABASE_PORT: z.string().regex(/^\d+$/).optional(),
  // Optional: the site must work without the recommendation service.
  RECO_API_URL: z.url().optional(),
  // Secret key of the villager pseudonyms (HMAC-SHA256). Changing it changes every pseudonym.
  PSEUDONYM_SECRET: z.string().min(16, 'PSEUDONYM_SECRET must be at least 16 characters'),
  // Seed only: folder holding the provided CSV files, and stock used when the catalog has none.
  SEED_DATA_DIR: z.string().default('../Data'),
  SEED_INITIAL_STOCK: z.coerce.number().int().nonnegative().default(50),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables. See README.md § Configuration.\n${z.prettifyError(parsed.error)}`,
    );
  }
  const data = parsed.data;
  return {
    ...data,
    DATABASE_URL: resolveDatabaseUrl(data.DATABASE_URL, data.DATABASE_HOST, data.DATABASE_PORT),
  };
}

export const env = parseEnv(process.env);
