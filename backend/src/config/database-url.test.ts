import { describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from './database-url.js';

const URL = 'postgresql://user:p%40ss@localhost:5433/flowshopper';

describe('resolveDatabaseUrl', () => {
  it('keeps the URL when no override is given', () => {
    expect(resolveDatabaseUrl(URL)).toBe(URL);
    expect(resolveDatabaseUrl('')).toBe('');
  });

  it('replaces the host and the port, and keeps the credentials and database', () => {
    expect(resolveDatabaseUrl(URL, 'db', '5432')).toBe('postgresql://user:p%40ss@db:5432/flowshopper');
  });

  it('can replace the host only', () => {
    expect(resolveDatabaseUrl(URL, 'db')).toBe('postgresql://user:p%40ss@db:5433/flowshopper');
  });
});
