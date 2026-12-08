import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager } from '../../test/fixtures.js';

// The site against the recommendation API mock (mocks/reco-mock, CONTRACT.md § 8), end to end:
// real HTTP, the real client (lib/reco.ts), and the mock in each of its modes. The site must show
// the AI's list when it answers, and its own best sellers when it is slow, down or failing.
// Needs the mock's dependencies: npm ci --prefix ../mocks/reco-mock

// The address and key are read once, when the app is imported: set before. A port of its own
// per run, so two runs on one machine do not meet.
const { PORT, KEY } = vi.hoisted(() => {
  const port = 20_000 + (process.pid % 20_000);
  process.env.RECO_API_URL = `http://127.0.0.1:${port}`;
  process.env.RECO_API_KEY = 'm'.repeat(40);
  return { PORT: port, KEY: process.env.RECO_API_KEY };
});

const MOCK_DIR = fileURLToPath(new URL('../../../../mocks/reco-mock/', import.meta.url));
let mock: ChildProcess | undefined;

/** Starts the mock in this mode, on its test data (products P-01 to P-07), and waits for it. */
async function startMock(mode: 'ok' | 'slow' | 'down' | 'error'): Promise<void> {
  const child = spawn(process.execPath, ['src/server.ts'], {
    cwd: MOCK_DIR,
    env: {
      ...process.env,
      PORT: String(PORT),
      RECO_API_KEY: KEY,
      RECO_MOCK_MODE: mode,
      // Past the site's timeout (800 ms), well before the test's.
      RECO_MOCK_DELAY_MS: '1500',
      DATA_DIR: 'test/data',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  mock = child;
  await new Promise<void>((resolve, reject) => {
    let errors = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('listening on')) resolve();
    });
    child.stderr?.on('data', (chunk: Buffer) => (errors += chunk.toString()));
    child.on('exit', (code) => reject(new Error(`reco-mock exited (${code}): ${errors}`)));
  });
}

async function stopMock(): Promise<void> {
  const child = mock;
  mock = undefined;
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    child.on('exit', resolve);
    child.kill();
  });
}

type ListBody = {
  fallback: boolean;
  items: { product: { id: string }; reasonCode: string | null; reason: string | null }[];
};

async function popular(): Promise<ListBody> {
  const res = await request(app).get('/recommendations/popular');
  expect(res.status).toBe(200);
  return (res.body as { data: ListBody }).data;
}

beforeEach(async () => {
  await resetDatabase();
  // Four of the mock's seven products; P-07 is not in this store.
  for (const id of ['P-01', 'P-02', 'P-05', 'P-06']) {
    await createProduct({ id, name: `Product ${id}`, priceCents: 100, stock: 10 });
  }
  // The store's own best seller, for its fallback: P-02.
  await createVillager('V-1');
  await prisma.order.create({
    data: {
      villagerId: 'V-1',
      status: 'CONFIRMED',
      totalCents: 300,
      items: { create: [{ productId: 'P-02', quantity: 3, unitPriceCents: 100 }] },
    },
  });
});
afterEach(stopMock);
afterAll(() => prisma.$disconnect());

describe('the site against the recommendation API mock', () => {
  it('ok: shows the AI list with its reasons, without what the store does not sell', async () => {
    await startMock('ok');

    const list = await popular();

    expect(list.fallback).toBe(false);
    expect(list.items.map((item) => item.product.id)).toEqual(['P-01', 'P-06', 'P-05', 'P-02']);
    expect(list.items[0]).toMatchObject({
      reasonCode: 'BEST_SELLER',
      reason: 'Bought 5 times on the island in the last 30 days',
    });
  });

  // One call each: three failures in a row pause the client, which would hide the next mode.
  it.each(['slow', 'down', 'error'] as const)(
    '%s: shows the store best sellers, without a reason',
    async (mode) => {
      await startMock(mode);

      const list = await popular();

      expect(list).toMatchObject({
        fallback: true,
        items: [{ product: { id: 'P-02' }, reasonCode: null, reason: null }],
      });
    },
    10_000,
  );
});
