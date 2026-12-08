import { z } from 'zod';
import { buildDatabaseUrl } from './database-url.js';

// Every environment variable read by the server and the seed is declared and validated here.
// Document new variables in README.md § Configuration and in backend/.env.example.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Database: either the PostgreSQL credentials (+ host and port), or a full DATABASE_URL.
  POSTGRES_USER: z.string().min(1).optional(),
  POSTGRES_PASSWORD: z.string().min(1).optional(),
  POSTGRES_DB: z.string().min(1).optional(),
  DATABASE_HOST: z.string().min(1).optional(),
  DATABASE_PORT: z.string().regex(/^\d+$/, 'DATABASE_PORT must be a number').optional(),
  DATABASE_URL: z.url().optional(),
  // Optional: the site must work without the recommendation service. Both are needed to call it.
  RECO_API_URL: z.url().optional(),
  // Key sent to the recommendation API (CONTRACT.md § 1): the same value as RECO_API_KEY in AI/.env.
  RECO_API_KEY: z.string().min(32, 'RECO_API_KEY must be at least 32 characters').optional(),
  // Optional: the requests that send it in X-Simulator-Key are marked simulated (docs/SIMULATOR.md).
  // Unset (production), the header is ignored: nobody can mark their traffic as simulated.
  SIMULATOR_KEY: z.string().min(32, 'SIMULATOR_KEY must be at least 32 characters').optional(),
  // The store's address: the only origin allowed by CORS and by the write check (auth module).
  SITE_ORIGIN: z.url().default('http://localhost:3000'),
  // Secret key of the villager pseudonyms (HMAC-SHA256). Changing it changes every pseudonym.
  PSEUDONYM_SECRET: z.string().min(16, 'PSEUDONYM_SECRET must be at least 16 characters'),
  // Secret added to every password before hashing (bcrypt), never stored in the database.
  // Changing it makes every existing password invalid.
  PASSWORD_PEPPER: z.string().min(32, 'PASSWORD_PEPPER must be at least 32 characters'),
  // Key that signs the login JWTs (HS256). Changing it logs everyone out.
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  // Stripe, test mode only: a live key is refused so no real payment can be made by mistake.
  STRIPE_SECRET_KEY: z
    .string()
    .regex(/^sk_test_\w+$/, 'STRIPE_SECRET_KEY must be a test key (sk_test_...)'),
  // Signing secret of the webhooks: printed by `stripe listen` in development.
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_\w+$/, 'STRIPE_WEBHOOK_SECRET must start with whsec_'),
  // Seed only: folder holding the provided CSV files, and stock used when the catalog has none.
  SEED_DATA_DIR: z.string().default('../Data'),
  SEED_INITIAL_STOCK: z.coerce.number().int().nonnegative().default(50),
  // Seed only: password of every demo account (villagers of the CSV files and Nook's team).
  // Without it, the seed creates no account.
  SEED_DEMO_PASSWORD: z
    .string()
    .min(12, 'SEED_DEMO_PASSWORD must be at least 12 characters')
    .optional(),
});

export type Env = z.infer<typeof envSchema> & { DATABASE_URL: string };

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables. See README.md § Configuration.\n${z.prettifyError(parsed.error)}`,
    );
  }
  const DATABASE_URL = buildDatabaseUrl(parsed.data);
  if (!DATABASE_URL) {
    throw new Error(
      'Invalid environment variables. See README.md § Configuration.\n' +
        'Set POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB (or a full DATABASE_URL).',
    );
  }
  return { ...parsed.data, DATABASE_URL };
}

export const env = parseEnv(process.env);
