import { describe, expect, it } from 'vitest';
import { cartChanged, stockChanged } from './outbox.service.js';

describe('cartChanged', () => {
  it('sends the added units, and the recommendation they came from', () => {
    expect(cartChanged({ productId: 'P', before: 1, after: 3 }, 'POPULAR')).toEqual([
      { type: 'cart_item_added', payload: { productId: 'P', quantity: 2 } },
      { type: 'reco_added_to_cart', payload: { productId: 'P', quantity: 2, type: 'POPULAR' } },
    ]);
  });

  it('sends the removed units, never as a recommendation', () => {
    expect(cartChanged({ productId: 'P', before: 3, after: 0 }, 'POPULAR')).toEqual([
      { type: 'cart_item_removed', payload: { productId: 'P', quantity: 3 } },
    ]);
  });

  it('sends nothing when the quantity does not change', () => {
    expect(cartChanged({ productId: 'P', before: 2, after: 2 })).toEqual([]);
  });
});

describe('stockChanged', () => {
  it('sends an oversold product at 0: the AI refuses a negative stock', () => {
    expect(stockChanged('P', -2).payload.quantity).toBe(0);
    expect(stockChanged('P', 7).payload.quantity).toBe(7);
  });
});
