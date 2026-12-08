import { randomUUID } from 'node:crypto';
import type Stripe from 'stripe';
import { env } from '../../config/env.js';
import type { OrderItem, Prisma } from '../../generated/prisma/client.js';
import type { StockUpdate } from '../../lib/realtime.types.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { stripe } from '../../lib/stripe.js';
import { getCart, removeOrderedFromCart } from '../cart/cart.service.js';
import type { CatalogEvent } from '../outbox/outbox.schemas.js';
import {
  recordCatalogEvents,
  recordVillagerEvents,
  stockChanged,
} from '../outbox/outbox.service.js';
import type { CheckoutLine } from './checkout.schemas.js';

/**
 * Prices are in hundredths of a bell; 100 bells are charged as 1 euro (DECISIONS.md), so a price
 * in bells is the amount in euro cents: a baguette of 173 bells is charged 1.73 euro.
 */
const CURRENCY = 'eur';
const HUNDREDTHS_OF_BELL_PER_EURO_CENT = 100;

/** Stripe's smallest charge in euro is 0.50 euro: 50 bells. */
export const MIN_ORDER_CENTS = 50 * HUNDREDTHS_OF_BELL_PER_EURO_CENT;

/** The amount Stripe charges for a price in hundredths of a bell, in euro cents. */
export function toEuroCents(priceCents: number): number {
  return Math.round(priceCents / HUNDREDTHS_OF_BELL_PER_EURO_CENT);
}

/** An unpaid checkout expires after this delay (Stripe's minimum is 30 minutes). */
const CHECKOUT_EXPIRY_MINUTES = 30;

export type NewCheckout = { orderId: string; checkoutUrl: string };

export type OrderConfirmationResult = {
  orderId: string;
  confirmed: boolean;
  villagerId: string | null;
  confirmedAt: Date;
  stockChanges: StockUpdate[];
};

/**
 * Starts the payment of an order: checks the products and their stock, opens a Stripe Checkout
 * session, then stores the order (PENDING), its lines and its payment. The order is confirmed
 * only by the webhook. Nothing is stored if Stripe fails.
 */
export async function createCheckout(
  villagerId: string,
  lines: CheckoutLine[],
): Promise<NewCheckout> {
  const products = await prisma.product.findMany({
    where: { id: { in: lines.map((line) => line.productId) }, active: true },
    include: { stock: true },
  });
  const items = lines.map((line) => {
    const product = products.find((p) => p.id === line.productId);
    if (!product) throw new HttpError(404, 'Product not available');
    if ((product.stock?.quantity ?? 0) < line.quantity) {
      throw new HttpError(409, `Not enough stock for ${product.name}`);
    }
    return { product, quantity: line.quantity };
  });
  const totalCents = items.reduce((sum, i) => sum + i.product.priceCents * i.quantity, 0);
  if (totalCents < MIN_ORDER_CENTS) {
    throw new HttpError(409, 'The minimum order is 50 bells');
  }

  const orderId = randomUUID();
  const session = await openCheckoutSession(orderId, items);

  await prisma.order.create({
    data: {
      id: orderId,
      villagerId,
      totalCents,
      items: {
        create: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          unitPriceCents: i.product.priceCents,
        })),
      },
      payment: { create: { checkoutSessionId: session.id, amountCents: totalCents } },
    },
  });
  return { orderId, checkoutUrl: session.url };
}

/** Opens the payment of the villager's cart as it is now. */
export async function checkoutCart(villagerId: string): Promise<NewCheckout> {
  const cart = await getCart(villagerId);
  if (cart.items.length === 0) throw new HttpError(409, 'Your cart is empty');
  if (!cart.canCheckout) {
    throw new HttpError(409, 'Some products in your cart cannot be ordered');
  }
  return createCheckout(
    villagerId,
    cart.items.map(({ productId, quantity }) => ({ productId, quantity })),
  );
}

/** Opens the Stripe session. Only the order id is sent: no personal data goes to Stripe. */
async function openCheckoutSession(
  orderId: string,
  items: { product: { name: string; priceCents: number }; quantity: number }[],
): Promise<{ id: string; url: string }> {
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: items.map((i) => ({
          quantity: i.quantity,
          price_data: {
            currency: CURRENCY,
            unit_amount: toEuroCents(i.product.priceCents),
            product_data: { name: i.product.name },
          },
        })),
        client_reference_id: orderId,
        metadata: { orderId },
        expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_EXPIRY_MINUTES * 60,
        success_url: `${env.SITE_ORIGIN}/orders/${orderId}`,
        cancel_url: `${env.SITE_ORIGIN}/cart`,
      },
      { idempotencyKey: `checkout-${orderId}` },
    );
  } catch (error) {
    logger.error({ err: error, orderId }, 'Stripe checkout session failed');
    throw new HttpError(502, 'Payment is unavailable, please try again later');
  }
  if (!session.url) throw new HttpError(502, 'Payment is unavailable, please try again later');
  return { id: session.id, url: session.url };
}

/**
 * Preserves the original confirmation API: returns the order id, or null for an unknown session.
 */
export async function confirmOrder(
  tx: Prisma.TransactionClient,
  checkoutSessionId: string,
  paymentIntentId: string | null,
): Promise<string | null> {
  const result = await confirmOrderWithChanges(tx, checkoutSessionId, paymentIntentId);
  return result?.orderId ?? null;
}

/**
 * Confirms a paid order and returns the changes needed for realtime notifications.
 * The caller must publish notifications only after its transaction commits.
 */
export async function confirmOrderWithChanges(
  tx: Prisma.TransactionClient,
  checkoutSessionId: string,
  paymentIntentId: string | null,
): Promise<OrderConfirmationResult | null> {
  const payment = await findCheckoutPayment(tx, checkoutSessionId);
  if (!payment) {
    logger.warn({ checkoutSessionId }, 'Paid checkout session has no order');
    return null;
  }

  const { order } = payment;
  const confirmedAt = new Date();
  const confirmed = await markOrderConfirmed(tx, order.id, confirmedAt);

  if (!confirmed) return buildUnconfirmedResult(order, confirmedAt);

  await tx.payment.update({
    where: { id: payment.id },
    data: { status: 'SUCCEEDED', paymentIntentId },
  });

  const stockChanges = await takeOutOfStock(tx, order.id, order.items);
  if (order.villagerId) await closeVillagerOrder(tx, order.villagerId, order);

  return {
    orderId: order.id,
    confirmed: true,
    villagerId: order.villagerId,
    confirmedAt,
    stockChanges,
  };
}

async function findCheckoutPayment(tx: Prisma.TransactionClient, checkoutSessionId: string) {
  return tx.payment.findUnique({
    where: { checkoutSessionId },
    include: { order: { include: { items: { orderBy: { productId: 'asc' } } } } },
  });
}

async function markOrderConfirmed(
  tx: Prisma.TransactionClient,
  orderId: string,
  confirmedAt: Date,
): Promise<boolean> {
  const result = await tx.order.updateMany({
    where: { id: orderId, status: 'PENDING' },
    data: { status: 'CONFIRMED', confirmedAt },
  });
  return result.count > 0;
}

function buildUnconfirmedResult(
  order: NonNullable<Awaited<ReturnType<typeof findCheckoutPayment>>>['order'],
  confirmedAt: Date,
): OrderConfirmationResult {
  logger.warn({ orderId: order.id, status: order.status }, 'Paid order was not pending');

  return {
    orderId: order.id,
    confirmed: false,
    villagerId: order.villagerId,
    confirmedAt: order.confirmedAt ?? confirmedAt,
    stockChanges: [],
  };
}

// The paid products leave the villager's cart, and the order goes to the AI (with the consent).
async function closeVillagerOrder(
  tx: Prisma.TransactionClient,
  villagerId: string,
  order: { id: string; totalCents: number; items: OrderItem[] },
): Promise<void> {
  await removeOrderedFromCart(
    tx,
    villagerId,
    order.items.map((item) => item.productId),
  );
  await recordVillagerEvents(tx, villagerId, [
    {
      type: 'order_confirmed',
      payload: {
        orderId: order.id,
        items: order.items.map(({ productId, quantity, unitPriceCents }) => ({
          productId,
          quantity,
          unitPriceCents,
        })),
        totalCents: order.totalCents,
      },
    },
  ]);
}

/**
 * Takes the ordered quantities out of the stock and records catalog events in the transaction.
 */
async function takeOutOfStock(
  tx: Prisma.TransactionClient,
  orderId: string,
  items: OrderItem[],
): Promise<StockUpdate[]> {
  const stocks: CatalogEvent[] = [];
  const changes: StockUpdate[] = [];

  for (const item of items) {
    const stock = await tx.stock.update({
      where: { productId: item.productId },
      data: { quantity: { decrement: item.quantity } },
    });
    if (stock.quantity < 0) {
      logger.warn(
        { orderId, productId: item.productId, stock: stock.quantity },
        'Product oversold',
      );
    }
    stocks.push(stockChanged(item.productId, stock.quantity));
    changes.push({
      productId: item.productId,
      quantity: stock.quantity,
      updatedAt: stock.updatedAt,
    });
  }

  await tx.stockMovement.createMany({
    data: items.map((item) => ({
      productId: item.productId,
      delta: -item.quantity,
      reason: 'ORDER' as const,
      orderId,
    })),
  });

  // Always sent: the stock is about the catalog, not about the villager (CONTRACT.md § 4.2).
  await recordCatalogEvents(tx, stocks);
  return changes;
}

/** Status of an unpaid order once its payment ends: abandoned checkout, or failed payment. */
const ORDER_STATUS_AFTER = { EXPIRED: 'EXPIRED', FAILED: 'CANCELLED' } as const;

/**
 * Closes the pending order of a checkout session that will not be paid. The stock is not
 * touched: it is only taken out when an order is confirmed. Returns the order id, or null for an
 * unknown session.
 */
export async function closeUnpaidOrder(
  tx: Prisma.TransactionClient,
  checkoutSessionId: string,
  paymentStatus: keyof typeof ORDER_STATUS_AFTER,
): Promise<string | null> {
  const payment = await tx.payment.findUnique({ where: { checkoutSessionId } });
  if (!payment) {
    logger.warn({ checkoutSessionId }, 'Checkout session has no order');
    return null;
  }
  const closed = await tx.order.updateMany({
    where: { id: payment.orderId, status: 'PENDING' },
    data: { status: ORDER_STATUS_AFTER[paymentStatus] },
  });
  if (closed.count === 0) {
    logger.warn({ orderId: payment.orderId }, 'Unpaid order was not pending');
    return payment.orderId;
  }
  await tx.payment.update({ where: { id: payment.id }, data: { status: paymentStatus } });
  return payment.orderId;
}
