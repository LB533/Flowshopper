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

  it('fails when DATABASE_URL is missing', async () => {
    vi.stubEnv('DATABASE_URL', undefined);

    await expect(loadEnv()).rejects.toThrow(/Invalid environment variables/);
  });
});
