import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { isDatabaseUp } from './health.service.js';

vi.mock('./health.service.js', () => ({ isDatabaseUp: vi.fn() }));

describe('GET /health', () => {
  beforeEach(() => {
    vi.mocked(isDatabaseUp).mockReset();
  });

  it('returns 200 when the database is up', async () => {
    vi.mocked(isDatabaseUp).mockResolvedValue(true);

    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 when the database is down', async () => {
    vi.mocked(isDatabaseUp).mockResolvedValue(false);

    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', database: 'down' });
  });
});

describe('unknown route', () => {
  it('returns 404', async () => {
    const res = await request(app).get('/does-not-exist');

    expect(res.status).toBe(404);
  });
});
