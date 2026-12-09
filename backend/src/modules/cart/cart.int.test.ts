import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager, loginAs } from '../../test/fixtures.js';
import { MAX_CART_LINES } from './cart.schemas.js';

// The recommendation API is outside the project: fetch is mocked (CODING.md § 12). Its address and
// key are set before the app is imported, since the configuration is read once.
vi.hoisted(() => {
  process.env.RECO_API_URL = 'http://reco.test:8000';
  process.env.RECO_API_KEY = 'k'.repeat(40);
});

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const fetchMock = vi.fn<typeof fetch>();
let cookie: string;

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  await resetDatabase();
  await createVillager('V-1');
  cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 120, stock: 3 });
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

type CartBody = {
  items: { productId: string; quantity: number; lineTotalCents: number; problem: unknown }[];
  totalCents: number;
  canCheckout: boolean;
};

// The route's response format (backend/CODING.md § 5).
function cartOf(res: request.Response): CartBody {
  return (res.body as { data: CartBody }).data;
}

function getCart() {
  return request(app).get('/cart').set('Cookie', cookie);
}

function putItem(productId: string, body: object) {
  return request(app)
    .put(`/cart/items/${productId}`)
    .set('Cookie', cookie)
    .set('Origin', ORIGIN)
    .send(body);
}

function deleteItem(productId: string) {
  return request(app)
    .delete(`/cart/items/${productId}`)
    .set('Cookie', cookie)
    .set('Origin', ORIGIN);
}

describe('access to the cart', () => {
  it('needs a logged-in villager', async () => {
    const anonymous = await request(app).get('/cart');
    const staffCookie = await loginAs({ email: 'nook.admin@nook.test', role: 'ADMIN' });
    const staff = await request(app).get('/cart').set('Cookie', staffCookie);

    expect(anonymous.status).toBe(401);
    expect(staff.status).toBe(403);
    expect(staff.body).toEqual({
      success: false,
      code: 403,
      message: 'Only villagers can do this',
    });
  });

  it('refuses a change that does not come from the store', async () => {
    const res = await request(app)
      .put('/cart/items/P-BREAD')
      .set('Cookie', cookie)
      .set('Origin', 'https://evil.example')
      .send({ quantity: 1 });

    expect(res.status).toBe(403);
    expect(await prisma.cartItem.count()).toBe(0);
  });
});

describe('GET /cart', () => {
  it('returns an empty cart that cannot be ordered', async () => {
    const res = await getCart();

    expect(res.status).toBe(200);
    expect(cartOf(res)).toEqual({ items: [], totalCents: 0, canCheckout: false });
  });
});

describe('PUT /cart/items/:productId', () => {
  it('adds a product, then sets its quantity, and keeps the total', async () => {
    await putItem('P-BREAD', { quantity: 2 });
    await putItem('P-MILK', { quantity: 1 });
    const res = await putItem('P-BREAD', { quantity: 3 });

    expect(res.status).toBe(200);
    expect(cartOf(res)).toMatchObject({
      items: [
        { productId: 'P-BREAD', quantity: 3, lineTotalCents: 750, problem: null },
        { productId: 'P-MILK', quantity: 1, lineTotalCents: 120, problem: null },
      ],
      totalCents: 870,
      canCheckout: true,
    });
  });

  it('does not double the quantity when the same request is sent twice', async () => {
    await putItem('P-BREAD', { quantity: 2 });
    const res = await putItem('P-BREAD', { quantity: 2 });

    expect(cartOf(res).items).toMatchObject([{ productId: 'P-BREAD', quantity: 2 }]);
  });

  it('keeps the recommendation that first led to the product', async () => {
    await putItem('P-BREAD', { quantity: 1, addedFrom: 'SIMILAR' });
    await putItem('P-BREAD', { quantity: 2, addedFrom: 'FOR_YOU' });

    const item = await prisma.cartItem.findFirstOrThrow({ where: { productId: 'P-BREAD' } });
    expect(item.addedFrom).toBe('SIMILAR');
  });

  it('refuses an unknown or inactive product', async () => {
    await prisma.product.update({ where: { id: 'P-MILK' }, data: { active: false } });

    const unknown = await putItem('P-NONE', { quantity: 1 });
    const inactive = await putItem('P-MILK', { quantity: 1 });

    for (const res of [unknown, inactive]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ success: false, code: 404, message: 'Product not available' });
    }
  });

  it('refuses more than the stock', async () => {
    const res = await putItem('P-MILK', { quantity: 4 });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, code: 409, message: 'Not enough stock for Milk' });
  });

  it('refuses a quantity of 0 or above 99', async () => {
    const zero = await putItem('P-BREAD', { quantity: 0 });
    const tooMany = await putItem('P-BREAD', { quantity: 100 });

    expect([zero.status, tooMany.status]).toEqual([400, 400]);
  });

  it('refuses a new product when the cart is full', async () => {
    const ids = Array.from({ length: MAX_CART_LINES + 1 }, (_, i) => `P-${i}`);
    for (const id of ids) await createProduct({ id, name: id, priceCents: 100, stock: 5 });
    for (const id of ids.slice(0, MAX_CART_LINES)) await putItem(id, { quantity: 1 });

    const res = await putItem(ids[MAX_CART_LINES] ?? '', { quantity: 1 });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, code: 409, message: 'Your cart is full' });
  });
});

describe('a cart that changed since the products were added', () => {
  it('shows what prevents ordering it', async () => {
    await putItem('P-BREAD', { quantity: 2 });
    await putItem('P-MILK', { quantity: 3 });
    await prisma.product.update({ where: { id: 'P-BREAD' }, data: { active: false } });
    await prisma.stock.update({ where: { productId: 'P-MILK' }, data: { quantity: 1 } });

    const res = await getCart();

    expect(cartOf(res)).toMatchObject({
      items: [
        { productId: 'P-BREAD', problem: 'UNAVAILABLE' },
        { productId: 'P-MILK', problem: 'NOT_ENOUGH_STOCK' },
      ],
      canCheckout: false,
    });
  });
});

describe('removing products', () => {
  it('takes one product out, and accepts a product that was not there', async () => {
    await putItem('P-BREAD', { quantity: 2 });
    await putItem('P-MILK', { quantity: 1 });

    const res = await deleteItem('P-BREAD');
    const absent = await deleteItem('P-NONE');

    expect(res.status).toBe(200);
    expect(cartOf(res).items).toMatchObject([{ productId: 'P-MILK' }]);
    expect(absent.status).toBe(200);
  });

  it('empties the cart', async () => {
    await putItem('P-BREAD', { quantity: 2 });

    const res = await request(app).delete('/cart').set('Cookie', cookie).set('Origin', ORIGIN);

    expect(res.status).toBe(200);
    expect(cartOf(res)).toEqual({ items: [], totalCents: 0, canCheckout: false });
  });
});

type OrderFixture = {
  source: 'SITE' | 'HISTORY';
  status?: 'CONFIRMED' | 'PENDING' | 'EXPIRED';
  confirmedAt: string;
  lines: { productId: string; quantity: number }[];
};

async function createOrder({ source, status = 'CONFIRMED', confirmedAt, lines }: OrderFixture) {
  await prisma.order.create({
    data: {
      villagerId: 'V-1',
      source,
      status,
      totalCents: 0,
      confirmedAt: status === 'CONFIRMED' ? new Date(confirmedAt) : null,
      createdAt: new Date(confirmedAt),
      items: { create: lines.map((l) => ({ ...l, unitPriceCents: 100 })) },
    },
  });
}

function redoUsualCart(origin = ORIGIN) {
  return request(app).post('/cart/usual').set('Cookie', cookie).set('Origin', origin);
}

type UsualBody = { cart: CartBody; added: number; skipped: unknown[] };

/** The AI's USUAL list holds these products, in this order. */
function aiAnswers(...productIds: string[]): void {
  const items = productIds.map((productId) => ({ productId, reasonCode: 'FREQUENT' }));
  const body = { success: true, code: 200, data: { type: 'USUAL', items } };
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

async function grantPersonalization(): Promise<void> {
  await prisma.consent.create({
    data: { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' },
  });
}

describe('POST /cart/usual', () => {
  it('puts back the products of the latest confirmed order, from the site or the history', async () => {
    await createOrder({
      source: 'HISTORY',
      confirmedAt: '2026-10-01',
      lines: [{ productId: 'P-MILK', quantity: 1 }],
    });
    await createOrder({
      source: 'SITE',
      confirmedAt: '2026-11-20',
      lines: [{ productId: 'P-BREAD', quantity: 2 }],
    });
    await createOrder({
      source: 'SITE',
      status: 'EXPIRED',
      confirmedAt: '2026-11-25',
      lines: [{ productId: 'P-MILK', quantity: 3 }],
    });

    const res = await redoUsualCart();

    expect(res.status).toBe(200);
    const body = (res.body as { data: UsualBody }).data;
    expect(body.added).toBe(1);
    expect(body.cart.items).toMatchObject([{ productId: 'P-BREAD', quantity: 2 }]);
    const item = await prisma.cartItem.findFirstOrThrow({ where: { productId: 'P-BREAD' } });
    expect(item.addedFrom).toBeNull();
  });

  it('uses the history when the villager never ordered on the site', async () => {
    await createOrder({
      source: 'HISTORY',
      confirmedAt: '2026-10-01',
      lines: [{ productId: 'P-MILK', quantity: 5 }],
    });

    const res = await redoUsualCart();

    // 5 ordered, 3 in stock.
    expect((res.body as { data: UsualBody }).data.cart.items).toMatchObject([
      { productId: 'P-MILK', quantity: 3 },
    ]);
  });

  it('returns 404 when there is no previous order', async () => {
    const res = await redoUsualCart();

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, code: 404, message: 'No previous order to repeat' });
  });

  it('with consent, puts back the AI usual list, marked USUAL, at the last quantities', async () => {
    await grantPersonalization();
    await prisma.villagerPreference.create({ data: { villagerId: 'V-1', allergens: ['milk'] } });
    await prisma.product.updateMany({ data: { allergenStatus: 'KNOWN' } });
    await createProduct({
      id: 'P-CHEESE',
      name: 'Cheese',
      priceCents: 400,
      stock: 10,
      allergens: ['milk'],
      allergenStatus: 'KNOWN',
    });
    await createProduct({ id: 'P-JAM', name: 'Jam', priceCents: 300, stock: 10 }); // UNKNOWN
    await createOrder({
      source: 'SITE',
      confirmedAt: '2026-11-20',
      lines: [{ productId: 'P-BREAD', quantity: 3 }],
    });
    aiAnswers('P-BREAD', 'P-CHEESE', 'P-JAM', 'P-MILK', 'P-BREAD');

    const res = await redoUsualCart();

    expect(res.status).toBe(200);
    expect((res.body as { data: UsualBody }).data.added).toBe(2);
    const items = await prisma.cartItem.findMany({ orderBy: { productId: 'asc' } });
    // No cheese (milk declared) and no jam (allergens unknown); milk was never ordered: 1.
    expect(items).toMatchObject([
      { productId: 'P-BREAD', quantity: 3, addedFrom: 'USUAL' },
      { productId: 'P-MILK', quantity: 1, addedFrom: 'USUAL' },
    ]);
  });

  it('falls back on the last order when the AI is down', async () => {
    await grantPersonalization();
    await createOrder({
      source: 'SITE',
      confirmedAt: '2026-11-20',
      lines: [{ productId: 'P-MILK', quantity: 2 }],
    });
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await redoUsualCart();

    expect(await prisma.cartItem.findMany()).toMatchObject([
      { productId: 'P-MILK', quantity: 2, addedFrom: null },
    ]);
  });

  it('never asks the AI without consent', async () => {
    await createOrder({
      source: 'SITE',
      confirmedAt: '2026-11-20',
      lines: [{ productId: 'P-MILK', quantity: 1 }],
    });

    await redoUsualCart();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('needs a logged-in villager and the store origin', async () => {
    const anonymous = await request(app).post('/cart/usual').set('Origin', ORIGIN);
    const otherSite = await redoUsualCart('https://evil.example');

    expect(anonymous.status).toBe(401);
    expect(otherSite.status).toBe(403);
  });
});
