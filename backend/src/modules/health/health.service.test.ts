import { describe, expect, it, vi } from 'vitest';
import { isDatabaseUp } from './health.service.js';

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock('../../lib/db.js', () => ({ prisma: { $queryRaw: queryRaw } }));

describe('isDatabaseUp', () => {
  it('is true when the database answers', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    expect(await isDatabaseUp()).toBe(true);
  });

  it('is false when the query fails', async () => {
    queryRaw.mockRejectedValue(new Error('connection refused'));

    expect(await isDatabaseUp()).toBe(false);
  });
});
