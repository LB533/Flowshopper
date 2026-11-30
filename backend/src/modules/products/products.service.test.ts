import { describe, expect, it } from 'vitest';
import { stockStatusOf, withDescendants } from './products.service.js';

describe('withDescendants', () => {
  const categories = [
    { id: 'food', parentId: null },
    { id: 'dairy', parentId: 'food' },
    { id: 'cheese', parentId: 'dairy' },
    { id: 'home', parentId: null },
  ];

  it('includes the subcategories on every level', () => {
    expect(withDescendants('food', categories)).toEqual(['food', 'dairy', 'cheese']);
  });

  it('returns only the category when it has none below it', () => {
    expect(withDescendants('home', categories)).toEqual(['home']);
  });
});

describe('stockStatusOf', () => {
  it('is out of stock at zero or without a stock row', () => {
    expect(stockStatusOf({ quantity: 0, alertThreshold: 5 })).toEqual({ status: 'OUT_OF_STOCK' });
    expect(stockStatusOf(null)).toEqual({ status: 'OUT_OF_STOCK' });
  });

  it('shows how many are left at or below the alert threshold', () => {
    expect(stockStatusOf({ quantity: 5, alertThreshold: 5 })).toEqual({
      status: 'LOW',
      remaining: 5,
    });
  });

  it('hides the quantity above the alert threshold', () => {
    expect(stockStatusOf({ quantity: 6, alertThreshold: 5 })).toEqual({ status: 'IN_STOCK' });
  });
});
