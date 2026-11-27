import type Stripe from 'stripe';
import { env } from '../../config/env.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { isUniqueViolation, prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { stripe } from '../../lib/stripe.js';

/**
 * The Stripe event of a webhook, once its signature is checked. A missing or invalid signature
 * throws a 400: the event is then never processed.
 */
export function constructStripeEvent(
  rawBody: unknown,
  signature: string | undefined,
): Stripe.Event {
  if (!Buffer.isBuffer(rawBody) || !signature) {
    throw new HttpError(400, 'Invalid webhook signature');
  }
  try {
    return stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new HttpError(400, 'Invalid webhook signature');
  }
}

/**
 * Handles a verified event exactly once. Its id is stored in the same transaction as its
 * processing: a second delivery (Stripe may send an event twice, even at the same time) fails on
 * the primary key and is ignored. If the processing fails, nothing is stored and Stripe sends the
 * event again later.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({ data: { id: event.id, type: event.type } });
      const orderId = await processStripeEvent(tx, event);
      await tx.webhookEvent.update({
        where: { id: event.id },
        data: { processedAt: new Date(), orderId },
      });
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    logger.info({ eventId: event.id, type: event.type }, 'Stripe event already processed');
  }
}

/** Applies an event to the orders; returns the id of the order it concerns, if any. */
function processStripeEvent(
  _tx: Prisma.TransactionClient,
  event: Stripe.Event,
): Promise<string | null> {
  // checkout.session.completed / expired / async_payment_failed: next pieces.
  logger.info({ eventId: event.id, type: event.type }, 'Stripe event not handled');
  return Promise.resolve(null);
}
