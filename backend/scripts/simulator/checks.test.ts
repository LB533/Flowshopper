import { describe, expect, it } from 'vitest';
import { allergenViolations, type ShownProduct } from './checks.js';

const product = (id: string, allergens: string[], known = true): ShownProduct => ({
  id,
  allergens,
  allergenStatus: known ? 'KNOWN' : 'UNKNOWN',
});

describe('allergenViolations', () => {
  it('finds a product that holds a declared allergen', () => {
    expect(allergenViolations(['milk', 'nuts'], [product('P-1', ['milk', 'soy'])])).toEqual([
      { productId: 'P-1', reason: 'contains milk' },
    ]);
  });

  it('finds a product whose allergens are unknown, when an allergen is declared', () => {
    expect(allergenViolations(['milk'], [product('P-2', [], false)])).toEqual([
      { productId: 'P-2', reason: 'allergens unknown' },
    ]);
  });

  it('finds nothing in a safe list, nor for a villager who declared nothing', () => {
    expect(allergenViolations(['milk'], [product('P-3', ['soy'])])).toEqual([]);
    expect(allergenViolations([], [product('P-4', ['milk'], false)])).toEqual([]);
  });
});
