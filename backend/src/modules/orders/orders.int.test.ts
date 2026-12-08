import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createPendingOrder, createProduct, createVillager, loginAs } from '../../test/fixtures.js';

beforeEach(async () => {
  await resetDatabase();
  await createVillager('V-1');
  await createVillager('V-2');
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-JAM', name: 'Jam', priceCents: 300, stock: 10 });
});
afterAll(() => prisma.$disconnect());

function orderOfV1() {
  return createPendingOrder({
    sessionId: 'cs_test_1',
    lines: [
      { productId: 'P-JAM', quantity: 1, unitPriceCents: 300 },
      { productId: 'P-BREAD', quantity: 2, unitPriceCents: 250 },
    ],
  });
}

describe('GET /orders/:id', () => {
  it('gives the villager their order, with the names and the prices paid', async () => {
    const orderId = await orderOfV1();
    const cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });

    const res = await request(app).get(`/orders/${orderId}`).set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect((res.body as { data: unknown }).data).toMatchObject({
      id: orderId,
      status: 'PENDING',
      totalCents: 800,
      confirmedAt: null,
      items: [
        { productId: 'P-BREAD', name: 'Bread', quantity: 2, unitPriceCents: 250 },
        { productId: 'P-JAM', name: 'Jam', quantity: 1, unitPriceCents: 300 },
      ],
    });
  });

  it("answers 404 for another villager's order and for an unknown one", async () => {
    const orderId = await orderOfV1();
    const cookie = await loginAs({ email: 'v2@nook.test', villagerId: 'V-2' });

    const other = await request(app).get(`/orders/${orderId}`).set('Cookie', cookie);
    const unknown = await request(app).get('/orders/nope').set('Cookie', cookie);

    expect(other.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(other.body).toEqual(unknown.body);
  });

  it('answers 401 without a session', async () => {
    const orderId = await orderOfV1();

    const res = await request(app).get(`/orders/${orderId}`);

    expect(res.status).toBe(401);
  });
});
