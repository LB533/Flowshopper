import type { OrderStatus } from './checkout.schemas';

/** How long the order page waits for the payment's confirmation, reading it again every 2 s. */
export const WATCH_INTERVAL_MS = 2000;
export const WATCH_MAX_TRIES = 15;

/** The title and the sentence of the order page, for each state of the order. */
export const ORDER_TEXTS: Record<OrderStatus, { title: string; text: string }> = {
  PENDING: {
    title: 'Your payment is being checked',
    text: 'This takes a few seconds. You can stay on this page: it changes by itself.',
  },
  CONFIRMED: {
    title: 'Thank you, your order is confirmed',
    text: 'Your payment went through. Here is what you ordered.',
  },
  CANCELLED: {
    title: 'The payment did not go through',
    text: 'Nothing was charged. Your cart still has your products: you can try again.',
  },
  EXPIRED: {
    title: 'The payment was not finished',
    text: 'Nothing was charged. Your cart still has your products: you can try again.',
  },
};

/** The smallest order, in hundredths of a bell: Stripe charges at least 0.50 euro (100 bells = 1 euro). */
export const MIN_ORDER_CENTS = 5_000;

export const MIN_ORDER_TEXT = 'The minimum order is 50 bells. Add a product to pay.';

/** What the villager reads when the payment cannot start, by the site server's answer. */
export function checkoutFailureText(code: number, message = ''): string {
  if (code === 401) return 'Your session has ended. Log in again to pay.';
  if (code === 409 && message.startsWith('The minimum order')) return MIN_ORDER_TEXT;
  if (code === 409)
    return 'Your cart changed: some products cannot be ordered. Check the lines above.';
  if (code === 0) return 'The store cannot reach its server. Check your connection and try again.';
  return 'The payment cannot start right now. Please try again in a moment.';
}
