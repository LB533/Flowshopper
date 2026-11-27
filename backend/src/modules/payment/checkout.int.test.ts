import type Stripe from 'stripe';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { stripe } from '../../lib/stripe.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createCheckout } from './checkout.service.js';

const VILLAGER = 'V-1';
const SESSION = { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' };

beforeEach(async () => {
  await resetDatabase();
  await prisma.villager.create({
    data: { id: VILLAGER, pseudonym: 'Villager-00000001', origin: 'SIGNUP' },
  });
  await prisma.category.create({ data: { id: 'food', name: 'Food' } });
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 120, stock: 3 });
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(() => prisma.$disconnect());

type ProductFixture = { id: string; name: string; priceCents: number; stock: number };

async function createProduct({ id, name, priceCents, stock }: ProductFixture) {
  await prisma.product.create({
    data: {
      id,
      name,
      categoryId: 'food',
      priceCents,
      quantity: '1',
      unit: 'PIECE',
      unitPriceCents: priceCents,
      allergens: [],
      allergenStatus: 'UNKNOWN',
      stock: { create: { quantity: stock } },
    },
  });
}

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
    expect(order).toMatchObject({ villagerId: VILLAGER, status: 'PENDING', totalCents: 620 });
    expect(order.items).toMatchObject([
      { productId: 'P-BREAD', quantity: 2, unitPriceCents: 250 },
      { productId: 'P-MILK', quantity: 1, unitPriceCents: 120 },
    ]);
    expect(order.payment).toMatchObject({
      checkoutSessionId: SESSION.id,
      status: 'PENDING',
      amountCents: 620,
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
