import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadEnv() {
  vi.resetModules();
  return (await import('./env.js')).env;
}

describe('env', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('applies defaults', async () => {
    vi.stubEnv('PORT', undefined);

    const env = await loadEnv();

    expect(env.PORT).toBe(4000);
    expect(env.RECO_API_URL).toBeUndefined();
  });

  it('reads and converts the variables', async () => {
    vi.stubEnv('PORT', '5000');
    vi.stubEnv('RECO_API_URL', 'http://reco:8000');

    const env = await loadEnv();

    expect(env.PORT).toBe(5000);
    expect(env.RECO_API_URL).toBe('http://reco:8000');
  });

  it('fails when neither DATABASE_URL nor the PostgreSQL variables are set', async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    vi.stubEnv('POSTGRES_USER', undefined);

    await expect(loadEnv()).rejects.toThrow(/Set POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB/);
  });

  it('fails when PSEUDONYM_SECRET is missing or too short', async () => {
    vi.stubEnv('PSEUDONYM_SECRET', 'short');

    await expect(loadEnv()).rejects.toThrow(/PSEUDONYM_SECRET/);
  });

  it('builds DATABASE_URL from the PostgreSQL variables when it is not set', async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    vi.stubEnv('POSTGRES_USER', 'u');
    vi.stubEnv('POSTGRES_PASSWORD', 'p@ss');
    vi.stubEnv('POSTGRES_DB', 'db');
    vi.stubEnv('DATABASE_HOST', 'db');
    vi.stubEnv('DATABASE_PORT', '5432');

    const env = await loadEnv();

    expect(env.DATABASE_URL).toBe('postgresql://u:p%40ss@db:5432/db');
  });

  it('applies the seed defaults', async () => {
    vi.stubEnv('SEED_DATA_DIR', undefined);
    vi.stubEnv('SEED_INITIAL_STOCK', undefined);

    const env = await loadEnv();

    expect(env.SEED_DATA_DIR).toBe('../Data');
    expect(env.SEED_INITIAL_STOCK).toBe(50);
  });
});
