import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createPendingOrder, createProduct, createVillager, loginAs } from '../../test/fixtures.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PATH = '/me/data';
const VILLAGER_ID = 'V-me-data';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** Returns the data payload of an API response. */
function data(res: request.Response): Record<string, unknown> {
  return (res.body as { data: Record<string, unknown> }).data;
}

/** Sends an authenticated GET request. */
function get(cookie: string) {
  return request(app).get(PATH).set('Cookie', cookie);
}

/** Sends an authenticated DELETE request with the required origin. */
function remove(cookie: string, body: object) {
  return request(app).delete(PATH).set('Origin', ORIGIN).set('Cookie', cookie).send(body);
}

/** Creates a customer, villager and authenticated session. */
async function createCustomer(): Promise<string> {
  await createVillager(VILLAGER_ID);

  return loginAs({
    email: 'me-data@nook.test',
    villagerId: VILLAGER_ID,
  });
}

/** Creates an order with one item and a payment for the test villager. */
async function createOrder(): Promise<string> {
  await createProduct({
    id: 'PRODUCT-1',
    name: 'Test product',
    priceCents: 500,
  });

  return createPendingOrder({
    sessionId: 'checkout-session-1',
    villagerId: VILLAGER_ID,
    lines: [
      {
        productId: 'PRODUCT-1',
        quantity: 2,
        unitPriceCents: 500,
      },
    ],
  });
}

describe('GET /me/data', () => {
  it('answers 401 without a session', async () => {
    const res = await request(app).get(PATH);

    expect(res.status).toBe(401);
  });

  it('answers 403 to a staff account', async () => {
    const cookie = await loginAs({
      email: 'admin@nook.test',
      role: 'ADMIN',
    });

    const res = await get(cookie);

    expect(res.status).toBe(403);
  });

  it('returns the profile, preferences, consents and orders', async () => {
    const cookie = await createCustomer();
    const orderId = await createOrder();

    await prisma.villagerPreference.create({
      data: {
        villagerId: VILLAGER_ID,
        largeText: true,
      },
    });

    await prisma.consent.create({
      data: {
        villagerId: VILLAGER_ID,
        purpose: 'ANALYTICS',
        granted: true,
        textVersion: '1',
      },
    });

    const res = await get(cookie);

    expect(res.status).toBe(200);
    expect(data(res).profile).toEqual(
      expect.objectContaining({
        id: VILLAGER_ID,
        pseudonym: `Villager-${VILLAGER_ID}`,
        email: 'me-data@nook.test',
      }),
    );
    expect(data(res).preferences).toEqual(
      expect.objectContaining({
        largeText: true,
      }),
    );
    expect(data(res).consents).toEqual({
      PERSONALIZATION: false,
      ANALYTICS: true,
    });
    expect(data(res).orders).toEqual([
      expect.objectContaining({
        id: orderId,
        totalCents: 1000,
      }),
    ]);
  });
});

describe('DELETE /me/data', () => {
  it('answers 400 without the explicit confirmation', async () => {
    const cookie = await createCustomer();

    const res = await remove(cookie, {});

    expect(res.status).toBe(400);
    expect(await prisma.villager.count()).toBe(1);
  });

  it('answers 400 when the confirmation is incorrect', async () => {
    const cookie = await createCustomer();

    const res = await remove(cookie, {
      confirmation: 'DELETE',
    });

    expect(res.status).toBe(400);
    expect(await prisma.villager.count()).toBe(1);
  });

  it('answers 403 to a staff account', async () => {
    const cookie = await loginAs({
      email: 'admin@nook.test',
      role: 'ADMIN',
    });

    const res = await remove(cookie, {
      confirmation: 'DELETE_MY_DATA',
    });

    expect(res.status).toBe(403);
  });

  it('erases personal data but preserves orders and payments', async () => {
    const cookie = await createCustomer();
    const orderId = await createOrder();

    await prisma.villagerPreference.create({
      data: {
        villagerId: VILLAGER_ID,
        largeText: true,
      },
    });

    await prisma.consent.create({
      data: {
        villagerId: VILLAGER_ID,
        purpose: 'ANALYTICS',
        granted: true,
        textVersion: '1',
      },
    });

    const res = await remove(cookie, {
      confirmation: 'DELETE_MY_DATA',
    });

    expect(res.status).toBe(200);
    expect(data(res)).toEqual({
      deleted: true,
      alreadyErased: false,
    });

    expect(await prisma.villager.count()).toBe(0);
    expect(await prisma.villagerPreference.count()).toBe(0);
    expect(await prisma.consent.count()).toBe(0);
    expect(await prisma.account.count()).toBe(0);
    expect(await prisma.authSession.count()).toBe(0);

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        payment: true,
      },
    });

    expect(order).not.toBeNull();
    expect(order?.villagerId).toBeNull();
    expect(order?.items).toHaveLength(1);
    expect(order?.payment).not.toBeNull();

    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.orderItem.count()).toBe(1);
    expect(await prisma.payment.count()).toBe(1);

    expect(
      await prisma.erasureRequest.findMany({
        select: {
          status: true,
          pendingVillagerId: true,
          villagerPseudonym: true,
        },
      }),
    ).toEqual([
      {
        status: 'SITE_DONE',
        pendingVillagerId: VILLAGER_ID,
        villagerPseudonym: `Villager-${VILLAGER_ID}`,
      },
    ]);
  });

  it('can be called again without creating another erasure request', async () => {
    const cookie = await createCustomer();

    const first = await remove(cookie, {
      confirmation: 'DELETE_MY_DATA',
    });

    expect(first.status).toBe(200);
    expect(data(first)).toEqual({
      deleted: true,
      alreadyErased: false,
    });

    const second = await remove(cookie, {
      confirmation: 'DELETE_MY_DATA',
    });

    expect(second.status).toBe(200);
    expect(data(second)).toEqual({
      deleted: false,
      alreadyErased: true,
    });

    expect(await prisma.erasureRequest.count()).toBe(1);
    expect(await prisma.villager.count()).toBe(0);
  });
});
