import { describe, expect, it } from 'vitest';
import { buildDatabaseUrl } from './database-url.js';

const parts = { POSTGRES_USER: 'flowshopper', POSTGRES_PASSWORD: 'change-me', POSTGRES_DB: 'shop' };

describe('buildDatabaseUrl', () => {
  it('builds the URL from the PostgreSQL variables, on localhost:5432 by default', () => {
    expect(buildDatabaseUrl(parts)).toBe('postgresql://flowshopper:change-me@localhost:5432/shop');
  });

  it('uses DATABASE_HOST and DATABASE_PORT (Docker, or another published port)', () => {
    expect(buildDatabaseUrl({ ...parts, DATABASE_HOST: 'db', DATABASE_PORT: '5433' })).toBe(
      'postgresql://flowshopper:change-me@db:5433/shop',
    );
  });

  it('encodes a password with special characters, which still parses back', () => {
    const password = 'p@ss:w/rd?#% é';
    const url = buildDatabaseUrl({ ...parts, POSTGRES_PASSWORD: password });

    expect(decodeURIComponent(new URL(url).password)).toBe(password);
    expect(new URL(url).hostname).toBe('localhost');
  });

  it('uses DATABASE_URL as it is, without applying the host or port', () => {
    const override = 'postgresql://t:t@localhost:5434/flowshopper_test';

    expect(buildDatabaseUrl({ ...parts, DATABASE_URL: override, DATABASE_PORT: '5433' })).toBe(
      override,
    );
  });

  it('returns an empty string when a PostgreSQL variable is missing', () => {
    expect(buildDatabaseUrl({ POSTGRES_USER: 'u', POSTGRES_DB: 'd' })).toBe('');
  });
});
