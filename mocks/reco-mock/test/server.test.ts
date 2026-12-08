import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { loadData } from '../src/data.ts';
import { createMockServer, type Mode } from '../src/server.ts';

const data = loadData(fileURLToPath(new URL('./data', import.meta.url)));
const KEY = 'test-key';
const REQUEST = {
  villagerId: null,
  sessionId: 'session',
  preferences: { diets: [], allergens: [], favoriteCategoryIds: [] },
};
let close: (() => Promise<void>) | undefined;

afterEach(async () => {
  await close?.();
  close = undefined;
});

/** Starts the mock on a free port; the base URL. */
async function start(mode: Mode, delayMs = 0): Promise<string> {
  const server = createMockServer({ apiKey: KEY, data, mode, delayMs });
  await new Promise<void>((done) => server.listen(0, done));
  close = () =>
    new Promise((done) => {
      server.closeAllConnections();
      server.close(() => done());
    });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function post(base: string, path: string, body: unknown, key = KEY) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('reco-mock server', () => {
  it('answers a recommendation in the contract format', async () => {
    const base = await start('ok');

    const response = await post(base, '/v1/recommendations/popular', { ...REQUEST, limit: 1 });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      code: 200,
      data: { type: 'POPULAR', items: [{ productId: 'P-01' }], emptyReason: null },
    });
  });

  it('refuses a missing or wrong key, but not on /health', async () => {
    const base = await start('ok');

    expect((await post(base, '/v1/recommendations/popular', REQUEST, 'wrong')).status).toBe(401);
    const health = await fetch(`${base}/health`);
    expect(await health.json()).toMatchObject({
      data: { contractVersion: '1.0.0', modelReady: true, models: { POPULAR: 'mock-1' } },
    });
  });

  it('says which fields are wrong, and the extra fields a type needs', async () => {
    const base = await start('ok');

    const tooMany = await post(base, '/v1/recommendations/popular', { ...REQUEST, limit: 51 });
    const noProduct = await post(base, '/v1/recommendations/similar', REQUEST);

    expect(tooMany.status).toBe(400);
    expect(await tooMany.json()).toEqual({
      success: false,
      code: 400,
      message: 'Invalid request',
      errors: [{ field: 'limit', message: 'Must be between 1 and 50' }],
    });
    expect((await noProduct.json()).errors).toEqual([
      { field: 'productId', message: 'Required for SIMILAR' },
    ]);
    expect((await post(base, '/v1/recommendations/nope', REQUEST)).status).toBe(404);
  });

  it('takes events and erases a villager', async () => {
    const base = await start('ok');
    const events = await post(base, '/v1/events', { events: [{ id: 'e-1', type: 'nope' }] });
    const erased = await fetch(`${base}/v1/villagers/V-A`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${KEY}` },
    });

    expect((await events.json()).data.rejected).toHaveLength(1);
    expect(await erased.json()).toEqual({
      success: true,
      code: 200,
      data: { villagerId: 'V-A', erased: true },
    });
  });

  it('slow: answers after the delay', async () => {
    const base = await start('slow', 200);
    const started = performance.now();

    const response = await post(base, '/v1/recommendations/popular', REQUEST);

    expect(response.status).toBe(200);
    expect(performance.now() - started).toBeGreaterThanOrEqual(190);
  });

  it('down: closes the connection without an answer, /health included', async () => {
    const base = await start('down');

    await expect(post(base, '/v1/recommendations/popular', REQUEST)).rejects.toThrow();
    await expect(fetch(`${base}/health`)).rejects.toThrow();
  });

  it('error: 500 on every /v1 route, while /health still answers', async () => {
    const base = await start('error');

    const response = await post(base, '/v1/recommendations/popular', REQUEST);

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ success: false, code: 500 });
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });
});
