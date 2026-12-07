import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager, loginAs } from '../../test/fixtures.js';

// The recommendation API is outside the project: fetch is mocked (CODING.md § 12). Its address and
// key are set before the app is imported, since the configuration is read once.
vi.hoisted(() => {
  process.env.RECO_API_URL = 'http://reco.test:8000';
  process.env.RECO_API_KEY = 'k'.repeat(40);
});

const fetchMock = vi.fn<typeof fetch>();
let cookie: string;

// By name, the store's order: black tea, green tea, mint tea, white tea.
const STORE_ORDER = ['P-BLACK', 'P-GREEN', 'P-MINT', 'P-WHITE'];

function idsOf(res: request.Response): string[] {
  return (res.body as { data: { items: { id: string }[] } }).data.items.map((item) => item.id);
}
function totalOf(res: request.Response): number {
  return (res.body as { data: { total: number } }).data.total;
}

/** The AI answers these products, in this order. */
function aiAnswers(...productIds: string[]): void {
  const items = productIds.map((productId) => ({ productId }));
  const body = { success: true, code: 200, data: { type: 'SEARCH_RERANK', items } };
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

function sentToAi(): Record<string, unknown> {
  const body = fetchMock.mock.lastCall?.[1]?.body;
  if (typeof body !== 'string') throw new Error('No request sent to the AI');
  return JSON.parse(body) as Record<string, unknown>;
}

function search(query: string, withCookie = true) {
  const req = request(app).get(`/products?${query}`);
  return withCookie ? req.set('Cookie', cookie) : req;
}

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  await resetDatabase();
  await createVillager('V-1');
  cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });
  await prisma.consent.create({
    data: { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' },
  });
  for (const [id, name] of [
    ['P-WHITE', 'White tea'],
    ['P-MINT', 'Mint tea'],
    ['P-GREEN', 'Green tea'],
    ['P-BLACK', 'Black tea'],
  ] as const) {
    await createProduct({ id, name, priceCents: 300, stock: 10 });
  }
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe('GET /products?q=, the AI order', () => {
  it('puts the AI products first, then the others in the store order', async () => {
    aiAnswers('P-WHITE', 'P-GHOST', 'P-MINT', 'P-WHITE');

    const res = await search('q=tea');

    expect(idsOf(res)).toEqual(['P-WHITE', 'P-MINT', 'P-BLACK', 'P-GREEN']);
    expect(totalOf(res)).toBe(4);
    expect(sentToAi()).toMatchObject({ villagerId: 'V-1', query: 'tea', productIds: STORE_ORDER });
  });

  it('cuts the pages from the AI order', async () => {
    aiAnswers('P-WHITE', 'P-MINT', 'P-GREEN', 'P-BLACK');

    const res = await search('q=tea&limit=2&offset=2');

    expect(idsOf(res)).toEqual(['P-GREEN', 'P-BLACK']);
    expect(totalOf(res)).toBe(4);
  });

  it('completes a page that goes past the 100 reordered results in the store order', async () => {
    const ids = Array.from({ length: 102 }, (_, i) => `P-${String(i).padStart(3, '0')}`);
    for (const id of ids) await createProduct({ id, name: `Herb ${id}`, priceCents: 100 });
    aiAnswers(...ids.slice(0, 100).toReversed());

    const res = await search('q=herb&offset=98&limit=4');

    expect(idsOf(res)).toEqual(['P-001', 'P-000', 'P-100', 'P-101']);
    expect(sentToAi().productIds).toHaveLength(100);
  });
});

describe('GET /products?q=, the store order kept', () => {
  it('for a visitor, a chosen sort, or a list without search', async () => {
    aiAnswers('P-WHITE');

    expect(idsOf(await search('q=tea', false))).toEqual(STORE_ORDER);
    expect(idsOf(await search('q=tea&sort=name'))).toEqual(STORE_ORDER);
    expect(idsOf(await search(''))).toEqual(STORE_ORDER);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('without the PERSONALIZATION consent', async () => {
    await prisma.consent.deleteMany();

    expect(idsOf(await search('q=tea'))).toEqual(STORE_ORDER);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('when the AI is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    expect(idsOf(await search('q=tea'))).toEqual(STORE_ORDER);
  });
});
