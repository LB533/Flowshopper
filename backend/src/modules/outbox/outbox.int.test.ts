import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createPendingOrder, createProduct, createVillager, loginAs } from '../../test/fixtures.js';
import { confirmOrder } from '../payment/checkout.service.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
let cookie: string;

/** The events waiting for the AI, in the order they were written. */
async function outbox() {
  const rows = await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } });
  return rows.map(({ type, villagerId, payload, recoFeature, productId }) => ({
    type,
    villagerId,
    payload,
    recoFeature,
    productId,
  }));
}

async function grantPersonalization(): Promise<void> {
  await prisma.consent.create({
    data: { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' },
  });
}

function write(method: 'put' | 'delete', path: string, body?: object) {
  return request(app)[method](path).set('Cookie', cookie).set('Origin', ORIGIN).send(body);
}

beforeEach(async () => {
  await resetDatabase();
  await createVillager('V-1');
  cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 120, stock: 1 });
});
afterAll(() => prisma.$disconnect());

describe('events about the villager', () => {
  it('writes nothing without the PERSONALIZATION consent', async () => {
    await write('put', '/cart/items/P-BREAD', { quantity: 2 });
    await write('put', '/me/preferences', { allergens: ['milk'] });

    expect(await outbox()).toEqual([]);
  });

  it('writes the cart changes, with the recommendation an addition came from', async () => {
    await grantPersonalization();

    await write('put', '/cart/items/P-BREAD', { quantity: 3, addedFrom: 'POPULAR' });
    await write('put', '/cart/items/P-BREAD', { quantity: 1 });
    await write('put', '/cart/items/P-MILK', { quantity: 1 });
    await write('delete', '/cart');

    const events = await outbox();
    expect(events.slice(0, 4)).toMatchObject([
      {
        type: 'cart_item_added',
        villagerId: 'V-1',
        payload: { productId: 'P-BREAD', quantity: 3 },
      },
      { type: 'reco_added_to_cart', recoFeature: 'POPULAR', productId: 'P-BREAD' },
      { type: 'cart_item_removed', payload: { productId: 'P-BREAD', quantity: 2 } },
      { type: 'cart_item_added', payload: { productId: 'P-MILK', quantity: 1 } },
    ]);
    // Emptying the cart: one removal per line, in any order.
    expect(events.slice(4).map((e) => e.payload)).toEqual(
      expect.arrayContaining([
        { productId: 'P-BREAD', quantity: 1 },
        { productId: 'P-MILK', quantity: 1 },
      ]),
    );
    expect(events).toHaveLength(6);
  });

  it('writes the declared preferences only, never a display need', async () => {
    await grantPersonalization();

    await write('put', '/me/preferences', { largeText: true });
    await write('put', '/me/preferences', { allergens: ['milk'], highContrast: true });

    expect(await outbox()).toEqual([
      {
        type: 'preferences_updated',
        villagerId: 'V-1',
        payload: { preferences: { diets: [], allergens: ['milk'], favoriteCategoryIds: [] } },
        recoFeature: null,
        productId: null,
      },
    ]);
  });
});

describe('events of a paid order', () => {
  async function payOrder(): Promise<string> {
    const orderId = await createPendingOrder({
      sessionId: 'cs_test_1',
      lines: [
        { productId: 'P-BREAD', quantity: 2, unitPriceCents: 250 },
        { productId: 'P-MILK', quantity: 3, unitPriceCents: 120 }, // 1 in stock: oversold
      ],
    });
    await prisma.$transaction((tx) => confirmOrder(tx, 'cs_test_1', 'pi_test_1'));
    return orderId;
  }

  it('writes the order with the consent, and the stock in any case, never below 0', async () => {
    await grantPersonalization();

    const orderId = await payOrder();

    const events = await outbox();
    expect(events.filter((e) => e.type === 'stock_changed').map((e) => e.payload)).toEqual(
      expect.arrayContaining([
        { productId: 'P-BREAD', quantity: 8 },
        { productId: 'P-MILK', quantity: 0 },
      ]),
    );
    expect(events.find((e) => e.type === 'order_confirmed')).toMatchObject({
      villagerId: 'V-1',
      payload: {
        orderId,
        items: [
          { productId: 'P-BREAD', quantity: 2, unitPriceCents: 250 },
          { productId: 'P-MILK', quantity: 3, unitPriceCents: 120 },
        ],
        totalCents: 860,
      },
    });
  });

  it('writes only the stock without the consent', async () => {
    await payOrder();

    expect((await outbox()).map((e) => e.type)).toEqual(['stock_changed', 'stock_changed']);
  });
});

describe('traffic of the simulator', () => {
  it('flags the events of a request sent with the simulator key, and only those', async () => {
    await grantPersonalization();

    await write('put', '/cart/items/P-BREAD', { quantity: 1 }).set(
      'X-Simulator-Key',
      env.SIMULATOR_KEY ?? '',
    );
    await write('put', '/cart/items/P-MILK', { quantity: 1 });

    const rows = await prisma.outboxEvent.findMany({
      orderBy: { createdAt: 'asc' },
      select: { productId: true, simulated: true },
    });
    expect(rows).toEqual([
      { productId: 'P-BREAD', simulated: true },
      { productId: 'P-MILK', simulated: false },
    ]);
  });
});
