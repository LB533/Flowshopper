import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { stripe } from '../../lib/stripe.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';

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
