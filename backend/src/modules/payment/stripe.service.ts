import type Stripe from 'stripe';
import { env } from '../../config/env.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { isUniqueViolation, prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { publishOrderConfirmed, publishStockUpdated } from '../../lib/realtime.js';
import { stripe } from '../../lib/stripe.js';
import {
  closeUnpaidOrder,
  confirmOrderWithChanges,
  type OrderConfirmationResult,
} from './checkout.service.js';

type StripeProcessingResult = {
  orderId: string | null;
  confirmedOrder: OrderConfirmationResult | null;
};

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
 * processing. Realtime notifications are published only after the transaction commits.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({ data: { id: event.id, type: event.type } });
      const processed = await processStripeEvent(tx, event);
      await tx.webhookEvent.update({
        where: { id: event.id },
        data: { processedAt: new Date(), orderId: processed.orderId },
      });
      return processed;
    });

    publishNotifications(result.confirmedOrder);
    logger.info(
      { eventId: event.id, type: event.type, orderId: result.orderId },
      'Stripe event processed',
    );
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    logger.info({ eventId: event.id, type: event.type }, 'Stripe event already processed');
  }
}

/** Applies a Stripe event to the orders and returns any newly confirmed order. */
async function processStripeEvent(
  tx: Prisma.TransactionClient,
  event: Stripe.Event,
): Promise<StripeProcessingResult> {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object;
      // A delayed payment method completes unpaid: async_payment_succeeded comes later.
      if (session.payment_status !== 'paid') {
        return { orderId: null, confirmedOrder: null };
      }
      const confirmation = await confirmOrderWithChanges(
        tx,
        session.id,
        paymentIntentIdOf(session),
      );
      return {
        orderId: confirmation?.orderId ?? null,
        confirmedOrder: confirmation?.confirmed ? confirmation : null,
      };
    }
    // A card refused on the checkout page does not end the session: the customer may try
    // another card. If they give up, the session expires.
    case 'checkout.session.expired': {
      const orderId = await closeUnpaidOrder(tx, event.data.object.id, 'EXPIRED');
      return { orderId, confirmedOrder: null };
    }
    case 'checkout.session.async_payment_failed': {
      const orderId = await closeUnpaidOrder(tx, event.data.object.id, 'FAILED');
      return { orderId, confirmedOrder: null };
    }
    default:
      logger.info({ eventId: event.id, type: event.type }, 'Stripe event not handled');
      return { orderId: null, confirmedOrder: null };
  }
}

/** Publishes order and stock notifications without affecting the committed payment. */
function publishNotifications(confirmation: OrderConfirmationResult | null): void {
  if (!confirmation) return;

  try {
    publishOrderConfirmed(
      {
        orderId: confirmation.orderId,
        status: 'CONFIRMED',
        confirmedAt: confirmation.confirmedAt,
      },
      confirmation.villagerId,
    );
  } catch (error) {
    logger.error({ err: error, orderId: confirmation.orderId }, 'Order notification failed');
  }

  if (confirmation.stockChanges.length === 0) return;

  try {
    publishStockUpdated({
      orderId: confirmation.orderId,
      changes: confirmation.stockChanges,
      occurredAt: confirmation.confirmedAt,
    });
  } catch (error) {
    logger.error({ err: error, orderId: confirmation.orderId }, 'Stock notification failed');
  }
}

function paymentIntentIdOf(session: Stripe.Checkout.Session): string | null {
  const intent = session.payment_intent;
  return typeof intent === 'string' ? intent : (intent?.id ?? null);
}
