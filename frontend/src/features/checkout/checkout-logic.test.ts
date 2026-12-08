import { describe, expect, it } from 'vitest';
import { checkoutFailureText, MIN_ORDER_TEXT, ORDER_TEXTS } from './checkout-logic';

describe('checkoutFailureText', () => {
  it('says what to do for each answer of the site server', () => {
    expect(checkoutFailureText(401)).toMatch(/Log in again/);
    expect(checkoutFailureText(409)).toMatch(/Check the lines above/);
    expect(checkoutFailureText(0)).toMatch(/cannot reach its server/);
    expect(checkoutFailureText(502)).toMatch(/try again in a moment/);
    expect(checkoutFailureText(409, 'The minimum order is 50 bells')).toBe(MIN_ORDER_TEXT);
  });
});

describe('ORDER_TEXTS', () => {
  it('never says a failed payment charged something', () => {
    expect(ORDER_TEXTS.CANCELLED.text).toMatch(/Nothing was charged/);
    expect(ORDER_TEXTS.EXPIRED.text).toMatch(/Nothing was charged/);
  });
});
