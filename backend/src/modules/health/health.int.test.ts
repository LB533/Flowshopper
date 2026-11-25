import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';
import { isDatabaseUp } from './health.service.js';

afterEach(() => {
  vi.restoreAllMocks();
});

// The real test database cannot be stopped during a test: a failing query stands for it.
function simulateDatabaseDown(): void {
  vi.spyOn(prisma, '$queryRaw').mockRejectedValue(new Error('connection refused'));
}

describe('isDatabaseUp', () => {
  it('is true when the database answers', async () => {
    expect(await isDatabaseUp()).toBe(true);
  });

  it('is false when the query fails', async () => {
    simulateDatabaseDown();

    expect(await isDatabaseUp()).toBe(false);
  });
});

describe('GET /health', () => {
  it('returns 200 when the database is up', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, code: 200, data: { database: 'up' } });
  });

  it('returns 503 when the database is down', async () => {
    simulateDatabaseDown();

    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, code: 503, message: 'Database unreachable' });
  });
});
