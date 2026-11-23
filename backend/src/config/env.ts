import { z } from 'zod';

// Every environment variable read by the server is declared and validated here.
// Document new variables in README.md § Configuration and in .env.example.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  // Optional: the site must work without the recommendation service.
  RECO_API_URL: z.url().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(
    `Invalid environment variables. See README.md § Configuration.\n${z.prettifyError(parsed.error)}`,
  );
}

export const env = parsed.data;
