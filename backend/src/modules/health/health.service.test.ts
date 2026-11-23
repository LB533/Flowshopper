import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../../lib/db.js';
import { isDatabaseUp } from './health.service.js';

vi.mock('../../lib/db.js', () => ({ prisma: { $queryRaw: vi.fn() } }));

describe('isDatabaseUp', () => {
  it('is true when the database answers', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ '?column?': 1 }]);

    expect(await isDatabaseUp()).toBe(true);
  });

  it('is false when the query fails', async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error('connection refused'));

    expect(await isDatabaseUp()).toBe(false);
  });
});
