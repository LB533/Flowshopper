import { describe, expect, it } from 'vitest';
import { MAX_CART_LINES } from './cart.schemas.js';
import { planUsualLines } from './cart.service.js';

function line(id: string, quantity: number, stock: number | null) {
  return {
    quantity,
    product: { id, name: id, active: true, stock: stock === null ? null : { quantity: stock } },
  };
}

function inactive(ordered: ReturnType<typeof line>) {
  return { ...ordered, product: { ...ordered.product, active: false } };
}

describe('planUsualLines', () => {
  it('puts back the ordered quantity, reduced to the stock and to 99', () => {
    const plan = planUsualLines([line('A', 3, 10), line('B', 5, 2), line('C', 120, 500)], []);

    expect(plan.toAdd).toEqual([
      { productId: 'A', quantity: 3 },
      { productId: 'B', quantity: 2 },
      { productId: 'C', quantity: 99 },
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it('leaves a product that is already in the cart as it is', () => {
    const plan = planUsualLines([line('A', 3, 10)], ['A']);

    expect(plan).toEqual({ toAdd: [], skipped: [] });
  });

  it('says why a product could not be put back', () => {
    const plan = planUsualLines(
      [inactive(line('OLD', 1, 10)), line('NONE', 1, 0), line('NOROW', 1, null)],
      [],
    );

    expect(plan.skipped).toEqual([
      { productId: 'OLD', name: 'OLD', reason: 'UNAVAILABLE' },
      { productId: 'NONE', name: 'NONE', reason: 'OUT_OF_STOCK' },
      { productId: 'NOROW', name: 'NOROW', reason: 'OUT_OF_STOCK' },
    ]);
  });

  it('stops adding when the cart is full', () => {
    const inCart = Array.from({ length: MAX_CART_LINES - 1 }, (_, i) => `IN-${i}`);

    const plan = planUsualLines([line('A', 1, 10), line('B', 1, 10)], inCart);

    expect(plan.toAdd).toEqual([{ productId: 'A', quantity: 1 }]);
    expect(plan.skipped).toEqual([{ productId: 'B', name: 'B', reason: 'CART_FULL' }]);
  });
});
