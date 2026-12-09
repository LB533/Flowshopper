import request from 'supertest';
import type Stripe from 'stripe';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { stripe } from '../../lib/stripe.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager, loginAs } from '../../test/fixtures.js';
import { createCheckout } from './checkout.service.js';

const VILLAGER = 'V-1';
const SESSION = { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' };

beforeEach(async () => {
  await resetDatabase();
  await createVillager(VILLAGER);
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 25_000, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 12_000, stock: 3 });
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(() => prisma.$disconnect());

// Stripe is outside the project: only its session creation is replaced.
function mockStripeSession() {
  return vi
    .spyOn(stripe.checkout.sessions, 'create')
    .mockResolvedValue(SESSION as Stripe.Response<Stripe.Checkout.Session>);
}

describe('createCheckout', () => {
  it('creates a pending order with its lines and payment', async () => {
    mockStripeSession();

    const checkout = await createCheckout(VILLAGER, [
      { productId: 'P-BREAD', quantity: 2 },
      { productId: 'P-MILK', quantity: 1 },
    ]);

    expect(checkout.checkoutUrl).toBe(SESSION.url);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: checkout.orderId },
      include: { items: { orderBy: { productId: 'asc' } }, payment: true },
    });
    expect(order).toMatchObject({ villagerId: VILLAGER, status: 'PENDING', totalCents: 62_000 });
    expect(order.items).toMatchObject([
      { productId: 'P-BREAD', quantity: 2, unitPriceCents: 25_000 },
      { productId: 'P-MILK', quantity: 1, unitPriceCents: 12_000 },
    ]);
    expect(order.payment).toMatchObject({
      checkoutSessionId: SESSION.id,
      status: 'PENDING',
      amountCents: 62_000,
    });
  });

  it('uses the prices of the database and sends only the order id to Stripe', async () => {
    const create = mockStripeSession();

    const { orderId } = await createCheckout(VILLAGER, [{ productId: 'P-BREAD', quantity: 2 }]);

    const [params, options] = create.mock.calls[0] ?? [];
    expect(params).toMatchObject({
      mode: 'payment',
      client_reference_id: orderId,
      metadata: { orderId },
      line_items: [
        {
          quantity: 2,
          price_data: { currency: 'eur', unit_amount: 250, product_data: { name: 'Bread' } },
        },
      ],
    });
    expect(params).not.toHaveProperty('customer_email');
    expect(params).not.toHaveProperty('customer');
    expect(options).toEqual({ idempotencyKey: `checkout-${orderId}` });
  });

  it('refuses an unknown or inactive product without calling Stripe', async () => {
    const create = mockStripeSession();
    await prisma.product.update({ where: { id: 'P-MILK' }, data: { active: false } });

    await expect(createCheckout(VILLAGER, [{ productId: 'P-NONE', quantity: 1 }])).rejects.toEqual(
      new HttpError(404, 'Product not available'),
    );
    await expect(createCheckout(VILLAGER, [{ productId: 'P-MILK', quantity: 1 }])).rejects.toEqual(
      new HttpError(404, 'Product not available'),
    );

    expect(create).not.toHaveBeenCalled();
    expect(await prisma.order.count()).toBe(0);
  });

  it('refuses a quantity above the stock without calling Stripe', async () => {
    const create = mockStripeSession();

    await expect(createCheckout(VILLAGER, [{ productId: 'P-MILK', quantity: 4 }])).rejects.toEqual(
      new HttpError(409, 'Not enough stock for Milk'),
    );

    expect(create).not.toHaveBeenCalled();
    expect(await prisma.order.count()).toBe(0);
  });

  it('refuses an order under 50 bells, the smallest charge of Stripe, without calling it', async () => {
    const create = mockStripeSession();
    await createProduct({ id: 'P-GUM', name: 'Gum', priceCents: 3_400, stock: 10 });

    await expect(createCheckout(VILLAGER, [{ productId: 'P-GUM', quantity: 1 }])).rejects.toEqual(
      new HttpError(409, 'The minimum order is 50 bells'),
    );

    expect(create).not.toHaveBeenCalled();
    expect(await prisma.order.count()).toBe(0);
  });

  it('charges 100 bells as 1 euro: a baguette of 173 bells costs 1.73 euro', async () => {
    const create = mockStripeSession();
    await createProduct({ id: 'P-BAGUETTE', name: 'Baguette', priceCents: 17_300, stock: 10 });

    await createCheckout(VILLAGER, [{ productId: 'P-BAGUETTE', quantity: 1 }]);

    expect(create.mock.calls[0]?.[0]).toMatchObject({
      line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: 173 } }],
    });
  });

  it('stores nothing when Stripe fails', async () => {
    vi.spyOn(stripe.checkout.sessions, 'create').mockRejectedValue(new Error('network down'));
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    await expect(createCheckout(VILLAGER, [{ productId: 'P-BREAD', quantity: 1 }])).rejects.toEqual(
      new HttpError(502, 'Payment is unavailable, please try again later'),
    );

    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.payment.count()).toBe(0);
  });
});

describe('POST /checkout', () => {
  const ORIGIN = new URL(env.SITE_ORIGIN).origin;

  async function fillCart(lines: { productId: string; quantity: number }[]) {
    await prisma.cart.create({ data: { villagerId: VILLAGER, items: { create: lines } } });
  }

  async function checkout(cookie: string) {
    return request(app).post('/checkout').set('Cookie', cookie).set('Origin', ORIGIN);
  }

  it('opens the payment of the cart, and leaves the cart as it is until it is paid', async () => {
    mockStripeSession();
    const cookie = await loginAs({ email: 'v1@nook.test', villagerId: VILLAGER });
    await fillCart([
      { productId: 'P-BREAD', quantity: 2 },
      { productId: 'P-MILK', quantity: 1 },
    ]);

    const res = await checkout(cookie);

    expect(res.status).toBe(201);
    const { orderId, checkoutUrl } = (
      res.body as { data: { orderId: string; checkoutUrl: string } }
    ).data;
    expect(checkoutUrl).toBe(SESSION.url);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: { orderBy: { productId: 'asc' } } },
    });
    expect(order).toMatchObject({ villagerId: VILLAGER, status: 'PENDING', totalCents: 62_000 });
    expect(order.items).toMatchObject([
      { productId: 'P-BREAD', quantity: 2 },
      { productId: 'P-MILK', quantity: 1 },
    ]);
    expect(await prisma.cartItem.count()).toBe(2);
  });

  it('refuses an empty cart, or one that cannot be ordered, without calling Stripe', async () => {
    const create = mockStripeSession();
    const cookie = await loginAs({ email: 'v1@nook.test', villagerId: VILLAGER });

    const empty = await checkout(cookie);
    await fillCart([{ productId: 'P-MILK', quantity: 3 }]);
    await prisma.stock.update({ where: { productId: 'P-MILK' }, data: { quantity: 1 } });
    const notEnough = await checkout(cookie);

    expect(empty.status).toBe(409);
    expect(empty.body).toEqual({ success: false, code: 409, message: 'Your cart is empty' });
    expect(notEnough.status).toBe(409);
    expect(notEnough.body).toEqual({
      success: false,
      code: 409,
      message: 'Some products in your cart cannot be ordered',
    });
    expect(create).not.toHaveBeenCalled();
    expect(await prisma.order.count()).toBe(0);
  });

  it('needs a logged-in villager', async () => {
    const staffCookie = await loginAs({ email: 'nook.store@nook.test', role: 'STORE_MANAGER' });

    const anonymous = await request(app).post('/checkout').set('Origin', ORIGIN);
    const staff = await checkout(staffCookie);

    expect(anonymous.status).toBe(401);
    expect(staff.status).toBe(403);
  });
});
