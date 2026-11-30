import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { stripe } from '../../lib/stripe.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createPendingOrder, createProduct, createVillager } from '../../test/fixtures.js';

beforeEach(resetDatabase);
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(() => prisma.$disconnect());

const EVENT_ID = 'evt_test_1';
const payload = JSON.stringify({ id: EVENT_ID, object: 'event', type: 'ping' });
const NOT_HANDLED = 'Stripe event not handled';

// Signed locally with the test secret, as Stripe would: no call to Stripe.
function sign(body: string, secret = env.STRIPE_WEBHOOK_SECRET): string {
  return stripe.webhooks.generateTestHeaderString({ payload: body, secret });
}

function postWebhook(signature?: string) {
  const req = request(app).post('/stripe/webhook').set('Content-Type', 'application/json');
  if (signature) req.set('Stripe-Signature', signature);
  return req.send(payload);
}

/** How many times the event was processed, from the logs. */
function processedCount(info: { mock: { calls: unknown[][] } }): number {
  return info.mock.calls.filter((call) => call[1] === NOT_HANDLED).length;
}

describe('POST /stripe/webhook', () => {
  it('accepts an event signed with the webhook secret and stores it as processed', async () => {
    const info = vi.spyOn(logger, 'info');

    const res = await postWebhook(sign(payload));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, code: 200, data: null });
    expect(info).toHaveBeenCalledWith({ eventId: EVENT_ID, type: 'ping' }, NOT_HANDLED);
    const stored = await prisma.webhookEvent.findUnique({ where: { id: EVENT_ID } });
    expect(stored).toMatchObject({ type: 'ping', orderId: null });
    expect(stored?.processedAt).toBeInstanceOf(Date);
  });

  it('processes an event received twice only once', async () => {
    const info = vi.spyOn(logger, 'info');

    const first = await postWebhook(sign(payload));
    const second = await postWebhook(sign(payload));

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(await prisma.webhookEvent.count()).toBe(1);
    expect(processedCount(info)).toBe(1);
  });

  it('processes an event delivered twice at the same time only once', async () => {
    const info = vi.spyOn(logger, 'info');

    const [first, second] = await Promise.all([
      postWebhook(sign(payload)),
      postWebhook(sign(payload)),
    ]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(await prisma.webhookEvent.count()).toBe(1);
    expect(processedCount(info)).toBe(1);
  });

  it('refuses an event signed with another secret, without processing it', async () => {
    const info = vi.spyOn(logger, 'info');

    const res = await postWebhook(sign(payload, 'whsec_another_secret'));

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, code: 400, message: 'Invalid webhook signature' });
    expect(info).not.toHaveBeenCalled();
  });

  it('refuses an event without signature, without processing it', async () => {
    const info = vi.spyOn(logger, 'info');

    const res = await postWebhook();

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, code: 400, message: 'Invalid webhook signature' });
    expect(info).not.toHaveBeenCalled();
  });

  it('stores nothing for an event with an invalid signature', async () => {
    await postWebhook(sign(payload, 'whsec_another_secret'));

    expect(await prisma.webhookEvent.count()).toBe(0);
  });
});

const SESSION_ID = 'cs_test_1';
const PAID = { id: SESSION_ID, payment_status: 'paid', payment_intent: 'pi_test_1' };

/** Sends a signed checkout.session event, as Stripe would. */
function sendCheckoutEvent(type: string, session: Record<string, unknown>, id = 'evt_checkout_1') {
  const body = JSON.stringify({
    id,
    object: 'event',
    type,
    data: { object: { object: 'checkout.session', ...session } },
  });
  return request(app)
    .post('/stripe/webhook')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', sign(body))
    .send(body);
}

/** A pending order of 2 breads (stock 10) and 1 milk (stock 3). */
async function createBreadAndMilkOrder(): Promise<string> {
  await createVillager();
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 120, stock: 3 });
  return createPendingOrder({
    sessionId: SESSION_ID,
    lines: [
      { productId: 'P-BREAD', quantity: 2, unitPriceCents: 250 },
      { productId: 'P-MILK', quantity: 1, unitPriceCents: 120 },
    ],
  });
}

async function stockOf(productId: string): Promise<number | undefined> {
  return (await prisma.stock.findUnique({ where: { productId } }))?.quantity;
}

describe('payment confirmed by the webhook', () => {
  it('confirms a paid order and takes its products out of the stock', async () => {
    const orderId = await createBreadAndMilkOrder();
    const info = vi.spyOn(logger, 'info');

    const res = await sendCheckoutEvent('checkout.session.completed', PAID);

    expect(res.status).toBe(200);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payment: true },
    });
    expect(order.status).toBe('CONFIRMED');
    expect(order.confirmedAt).toBeInstanceOf(Date);
    expect(order.payment).toMatchObject({ status: 'SUCCEEDED', paymentIntentId: 'pi_test_1' });
    expect([await stockOf('P-BREAD'), await stockOf('P-MILK')]).toEqual([8, 2]);
    const movements = await prisma.stockMovement.findMany({ orderBy: { productId: 'asc' } });
    expect(movements).toMatchObject([
      { productId: 'P-BREAD', delta: -2, reason: 'ORDER', orderId },
      { productId: 'P-MILK', delta: -1, reason: 'ORDER', orderId },
    ]);
    const event = await prisma.webhookEvent.findUniqueOrThrow({ where: { id: 'evt_checkout_1' } });
    expect(event.orderId).toBe(orderId);
    expect(info).toHaveBeenCalledWith(
      { eventId: 'evt_checkout_1', type: 'checkout.session.completed', orderId },
      'Stripe event processed',
    );
  });

  it('takes the paid products out of the cart, and keeps one added since the checkout', async () => {
    await createBreadAndMilkOrder();
    await createProduct({ id: 'P-JAM', name: 'Jam', priceCents: 300, stock: 5 });
    await prisma.cart.create({
      data: {
        villagerId: 'V-1',
        items: {
          create: [
            { productId: 'P-BREAD', quantity: 2 },
            { productId: 'P-MILK', quantity: 1 },
            { productId: 'P-JAM', quantity: 1 },
          ],
        },
      },
    });

    await sendCheckoutEvent('checkout.session.completed', PAID);

    const left = await prisma.cartItem.findMany({ select: { productId: true } });
    expect(left).toEqual([{ productId: 'P-JAM' }]);
  });

  it('takes the stock out only once when the payment event is received twice', async () => {
    await createBreadAndMilkOrder();

    await sendCheckoutEvent('checkout.session.completed', PAID);
    await sendCheckoutEvent('checkout.session.completed', PAID);

    expect([await stockOf('P-BREAD'), await stockOf('P-MILK')]).toEqual([8, 2]);
    expect(await prisma.stockMovement.count()).toBe(2);
  });

  it('keeps an unpaid completed checkout pending, then confirms it on async_payment_succeeded', async () => {
    const orderId = await createBreadAndMilkOrder();

    await sendCheckoutEvent('checkout.session.completed', { ...PAID, payment_status: 'unpaid' });

    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe(
      'PENDING',
    );
    expect(await stockOf('P-BREAD')).toBe(10);

    await sendCheckoutEvent('checkout.session.async_payment_succeeded', PAID, 'evt_checkout_2');

    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe(
      'CONFIRMED',
    );
    expect(await stockOf('P-BREAD')).toBe(8);
  });

  it('ignores a paid session that has no order', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    const res = await sendCheckoutEvent('checkout.session.completed', PAID);

    expect(res.status).toBe(200);
    expect(warn).toHaveBeenCalledWith(
      { checkoutSessionId: SESSION_ID },
      'Paid checkout session has no order',
    );
    expect(await prisma.stockMovement.count()).toBe(0);
  });

  it('confirms an oversold order and lets the stock go below zero', async () => {
    const orderId = await createBreadAndMilkOrder();
    await prisma.stock.update({ where: { productId: 'P-MILK' }, data: { quantity: 0 } });
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    await sendCheckoutEvent('checkout.session.completed', PAID);

    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe(
      'CONFIRMED',
    );
    expect(await stockOf('P-MILK')).toBe(-1);
    expect(warn).toHaveBeenCalledWith(
      { orderId, productId: 'P-MILK', stock: -1 },
      'Product oversold',
    );
  });

  it('stores nothing when the processing fails, so Stripe sends the event again', async () => {
    await createVillager();
    await createProduct({ id: 'P-NOSTOCK', name: 'No stock row', priceCents: 100 });
    const orderId = await createPendingOrder({
      sessionId: SESSION_ID,
      lines: [{ productId: 'P-NOSTOCK', quantity: 1, unitPriceCents: 100 }],
    });
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const info = vi.spyOn(logger, 'info');

    const res = await sendCheckoutEvent('checkout.session.completed', PAID);

    expect(res.status).toBe(500);
    expect(info).not.toHaveBeenCalledWith(expect.anything(), 'Stripe event processed');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe(
      'PENDING',
    );
    expect(await prisma.webhookEvent.count()).toBe(0);
  });
});

describe('unpaid order closed by the webhook', () => {
  it('expires a pending order whose checkout was abandoned, without touching the stock', async () => {
    const orderId = await createBreadAndMilkOrder();

    const res = await sendCheckoutEvent('checkout.session.expired', { id: SESSION_ID });

    expect(res.status).toBe(200);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payment: true },
    });
    expect(order.status).toBe('EXPIRED');
    expect(order.payment?.status).toBe('EXPIRED');
    expect([await stockOf('P-BREAD'), await stockOf('P-MILK')]).toEqual([10, 3]);
    expect(await prisma.stockMovement.count()).toBe(0);
  });

  it('cancels a pending order whose delayed payment failed', async () => {
    const orderId = await createBreadAndMilkOrder();

    await sendCheckoutEvent('checkout.session.async_payment_failed', { id: SESSION_ID });

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payment: true },
    });
    expect(order.status).toBe('CANCELLED');
    expect(order.payment?.status).toBe('FAILED');
    expect(await stockOf('P-BREAD')).toBe(10);
  });

  it('never closes an order that is already confirmed', async () => {
    const orderId = await createBreadAndMilkOrder();
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    await sendCheckoutEvent('checkout.session.completed', PAID);
    await sendCheckoutEvent('checkout.session.expired', { id: SESSION_ID }, 'evt_checkout_2');

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payment: true },
    });
    expect(order.status).toBe('CONFIRMED');
    expect(order.payment?.status).toBe('SUCCEEDED');
    expect(await stockOf('P-BREAD')).toBe(8);
  });

  it('ignores an expired session that has no order', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    const res = await sendCheckoutEvent('checkout.session.expired', { id: SESSION_ID });

    expect(res.status).toBe(200);
    expect(warn).toHaveBeenCalledWith(
      { checkoutSessionId: SESSION_ID },
      'Checkout session has no order',
    );
  });
});
