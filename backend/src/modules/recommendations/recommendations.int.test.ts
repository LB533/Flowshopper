import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager, loginAs } from '../../test/fixtures.js';
import { forgetBestSellerRanking } from './best-sellers.js';

// The recommendation API is outside the project: fetch is mocked (CODING.md § 12). Its address and
// key are set before the app is imported, since the configuration is read once.
const RECO_URL = vi.hoisted(() => {
  process.env.RECO_API_URL = 'http://reco.test:8000';
  process.env.RECO_API_KEY = 'k'.repeat(40);
  return process.env.RECO_API_URL;
});

const fetchMock = vi.fn<typeof fetch>();
let cookie: string;

type Item = { product: { id: string }; reasonCode: string | null };
type ListBody = { type: string; fallback: boolean; items: Item[] };

function listOf(res: request.Response): ListBody {
  return (res.body as { data: ListBody }).data;
}
function idsOf(res: request.Response): string[] {
  return listOf(res).items.map((item) => item.product.id);
}

/** The AI answers these products, in this order, each with a reason. */
function aiAnswers(...productIds: string[]): void {
  const items = productIds.map((productId) => ({ productId, score: 0.5, reasonCode: 'POPULAR' }));
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ success: true, code: 200, data: { type: 'X', items } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

/** The body of the last request sent to the AI. */
function sentToAi(): Record<string, unknown> {
  const body = fetchMock.mock.lastCall?.[1]?.body;
  if (typeof body !== 'string') throw new Error('No request sent to the AI');
  return JSON.parse(body) as Record<string, unknown>;
}

/** An order of V-1 for this quantity of the product: confirmed ones count in the best sellers. */
async function sell(
  productId: string,
  quantity: number,
  status: 'CONFIRMED' | 'PENDING' = 'CONFIRMED',
) {
  await prisma.order.create({
    data: {
      villagerId: 'V-1',
      status,
      totalCents: 100 * quantity,
      items: { create: [{ productId, quantity, unitPriceCents: 100 }] },
    },
  });
}

async function grantPersonalization(): Promise<void> {
  await prisma.consent.create({
    data: { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' },
  });
}

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  forgetBestSellerRanking(); // each test sells its own products
  await resetDatabase();
  await createVillager('V-1');
  cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });
  await prisma.category.create({ data: { id: 'drinks', name: 'Drinks' } });
  const known = { allergenStatus: 'KNOWN' } as const;
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10, ...known });
  await createProduct({
    id: 'P-CHEESE',
    name: 'Cheese',
    priceCents: 400,
    stock: 10,
    allergens: ['milk'],
    ...known,
  });
  await createProduct({ id: 'P-JAM', name: 'Jam', priceCents: 300, stock: 10 }); // allergens UNKNOWN
  await createProduct({ id: 'P-EMPTY', name: 'Empty', priceCents: 100, stock: 0, ...known });
  await createProduct({
    id: 'P-OLD',
    name: 'Old',
    priceCents: 100,
    stock: 5,
    active: false,
    ...known,
  });
  const drinks = { categoryId: 'drinks', stock: 10, ...known };
  await createProduct({ id: 'P-JUICE', name: 'Juice', priceCents: 200, ...drinks });
  await createProduct({ id: 'P-TEA', name: 'Tea', priceCents: 150, ...drinks });
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe('GET /recommendations/:type, from the AI', () => {
  it('shows the AI list to a visitor, without what the store cannot sell', async () => {
    aiAnswers('P-EMPTY', 'P-JAM', 'P-OLD', 'P-GHOST', 'P-BREAD', 'P-JAM');

    const res = await request(app).get('/recommendations/popular');

    expect(res.status).toBe(200);
    expect(listOf(res)).toMatchObject({ type: 'POPULAR', fallback: false });
    expect(idsOf(res)).toEqual(['P-JAM', 'P-BREAD']); // the AI's order, each product once
    expect(listOf(res).items[0]?.reasonCode).toBe('POPULAR');
    expect(fetchMock.mock.lastCall?.[0]).toBe(`${RECO_URL}/v1/recommendations/popular`);
    expect(sentToAi()).toMatchObject({ villagerId: null, limit: 6 });
  });

  it('always drops the declared and unknown allergens, but sends nothing without consent', async () => {
    await prisma.villagerPreference.create({ data: { villagerId: 'V-1', allergens: ['milk'] } });
    aiAnswers('P-CHEESE', 'P-JAM', 'P-BREAD');

    const res = await request(app).get('/recommendations/popular').set('Cookie', cookie);

    expect(idsOf(res)).toEqual(['P-BREAD']);
    expect(sentToAi()).toMatchObject({
      villagerId: null,
      preferences: { diets: [], allergens: [], favoriteCategoryIds: [] },
    });
  });

  it('with consent, sends the villager and leaves out the cart', async () => {
    await grantPersonalization();
    await prisma.villagerPreference.create({
      data: { villagerId: 'V-1', allergens: ['milk'], suggestionLimit: 3 },
    });
    await prisma.cart.create({
      data: { villagerId: 'V-1', items: { create: [{ productId: 'P-TEA', quantity: 1 }] } },
    });
    aiAnswers('P-TEA', 'P-BREAD', 'P-JUICE');

    const res = await request(app).get('/recommendations/buy-again').set('Cookie', cookie);

    expect(idsOf(res)).toEqual(['P-BREAD', 'P-JUICE']);
    expect(sentToAi()).toMatchObject({
      villagerId: 'V-1',
      preferences: { allergens: ['milk'] },
      limit: 3,
      excludeProductIds: ['P-TEA'],
    });
  });
});

describe('GET /recommendations/:type, the fallback', () => {
  it('shows the confirmed best sellers, without reason, when the AI is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await sell('P-BREAD', 2);
    await sell('P-JUICE', 5);
    await sell('P-TEA', 9, 'PENDING'); // not paid: not counted
    await sell('P-EMPTY', 20); // out of stock: never shown

    const res = await request(app).get('/recommendations/popular');

    expect(listOf(res)).toMatchObject({ fallback: true });
    expect(idsOf(res)).toEqual(['P-JUICE', 'P-BREAD']);
    expect(listOf(res).items.every((item) => item.reasonCode === null)).toBe(true);
  });

  it('never asks the AI for a personal list without consent', async () => {
    await sell('P-BREAD', 1);

    const res = await request(app).get('/recommendations/for-you').set('Cookie', cookie);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(listOf(res)).toMatchObject({ type: 'FOR_YOU', fallback: true });
    expect(idsOf(res)).toEqual(['P-BREAD']);
  });

  it('uses the best sellers of the same subcategory for a similar product', async () => {
    aiAnswers(); // an empty list
    await sell('P-BREAD', 9);
    await sell('P-TEA', 3);
    await sell('P-JUICE', 1);

    const res = await request(app).get('/recommendations/similar?productId=P-JUICE');

    expect(sentToAi()).toMatchObject({ productId: 'P-JUICE', excludeProductIds: ['P-JUICE'] });
    expect(idsOf(res)).toEqual(['P-TEA']); // not the bread, nor the juice itself
  });
});

describe('GET /recommendations/:type, wrong requests', () => {
  it('refuses an unknown type, a missing or unknown product, and a wrong limit', async () => {
    const unknownType = await request(app).get('/recommendations/search-rerank');
    const noProduct = await request(app).get('/recommendations/replace');
    const unknownProduct = await request(app).get('/recommendations/similar?productId=P-GHOST');
    const tooMany = await request(app).get('/recommendations/popular?limit=51');

    expect(unknownType.status).toBe(400);
    expect(noProduct.status).toBe(400);
    expect(unknownProduct.status).toBe(404);
    expect(tooMany.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
