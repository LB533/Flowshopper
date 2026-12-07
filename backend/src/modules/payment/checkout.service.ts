import { randomUUID } from 'node:crypto';
import type Stripe from 'stripe';
import { env } from '../../config/env.js';
import type { OrderItem, Prisma } from '../../generated/prisma/client.js';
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

/** Prices are in hundredths of a bell; 1 bell is charged as 1 euro (DECISIONS.md). */
const CURRENCY = 'eur';
/** An unpaid checkout expires after this delay (Stripe's minimum is 30 minutes). */
const CHECKOUT_EXPIRY_MINUTES = 30;

export type NewCheckout = { orderId: string; checkoutUrl: string };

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
            unit_amount: i.product.priceCents,
            product_data: { name: i.product.name },
          },
        })),
        client_reference_id: orderId,
        metadata: { orderId },
        expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_EXPIRY_MINUTES * 60,
        success_url: `${env.SITE_ORIGIN}/orders/${orderId}`,
        cancel_url: `${env.SITE_ORIGIN}/cart`,
      },
      // Retrying the same order never opens a second session.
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
 * Confirms the order paid through this checkout session and takes its products out of the
 * stock, inside the webhook's transaction. Returns the order id, or null for an unknown session.
 */
export async function confirmOrder(
  tx: Prisma.TransactionClient,
  checkoutSessionId: string,
  paymentIntentId: string | null,
): Promise<string | null> {
  const payment = await tx.payment.findUnique({
    where: { checkoutSessionId },
    include: { order: { include: { items: { orderBy: { productId: 'asc' } } } } },
  });
  if (!payment) {
    logger.warn({ checkoutSessionId }, 'Paid checkout session has no order');
    return null;
  }
  const { order } = payment;
  const confirmed = await tx.order.updateMany({
    where: { id: order.id, status: 'PENDING' },
    data: { status: 'CONFIRMED', confirmedAt: new Date() },
  });
  if (confirmed.count === 0) {
    logger.warn({ orderId: order.id, status: order.status }, 'Paid order was not pending');
    return order.id;
  }
  await tx.payment.update({
    where: { id: payment.id },
    data: { status: 'SUCCEEDED', paymentIntentId },
  });
  await takeOutOfStock(tx, order.id, order.items);
  // An order of an erased villager has no villager any more: no cart, no event about them.
  if (order.villagerId) await closeVillagerOrder(tx, order.villagerId, order);
  return order.id;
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
 * Takes the ordered quantities out of the stock. The customer has already paid: a product sold
 * out in the meantime goes below zero and is logged, to be refunded by hand.
 */
async function takeOutOfStock(
  tx: Prisma.TransactionClient,
  orderId: string,
  items: OrderItem[],
): Promise<void> {
  const stocks: CatalogEvent[] = [];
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
