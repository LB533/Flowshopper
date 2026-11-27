import { describe, expect, it } from 'vitest';
import { checkoutLinesSchema } from './checkout.schemas.js';

describe('checkoutLinesSchema', () => {
  it('accepts distinct products with positive quantities', () => {
    const lines = [
      { productId: 'P-1', quantity: 1 },
      { productId: 'P-2', quantity: 3 },
    ];

    expect(checkoutLinesSchema.parse(lines)).toEqual(lines);
  });

  it('refuses the same product twice', () => {
    const lines = [
      { productId: 'P-1', quantity: 1 },
      { productId: 'P-1', quantity: 2 },
    ];

    expect(checkoutLinesSchema.safeParse(lines).success).toBe(false);
  });

  it('refuses a quantity of zero', () => {
    expect(checkoutLinesSchema.safeParse([{ productId: 'P-1', quantity: 0 }]).success).toBe(false);
  });

  it('refuses an empty order', () => {
    expect(checkoutLinesSchema.safeParse([]).success).toBe(false);
  });
});
