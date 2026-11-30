import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager, loginAs } from '../../test/fixtures.js';
import { MAX_CART_LINES } from './cart.schemas.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
let cookie: string;

beforeEach(async () => {
  await resetDatabase();
  await createVillager('V-1');
  cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 120, stock: 3 });
});
afterAll(() => prisma.$disconnect());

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
      message: 'Only villagers have a cart',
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
