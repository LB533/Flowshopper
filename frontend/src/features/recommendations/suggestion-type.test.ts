import { describe, expect, it } from 'vitest';
import { suggestionTypeFor } from './suggestion-type';

// A product in stock with known allergens; each test changes one thing.
const BASE = {
  stock: { status: 'IN_STOCK' },
  allergens: ['milk'],
  allergenStatus: 'KNOWN',
} as unknown as Parameters<typeof suggestionTypeFor>[0];

describe('suggestionTypeFor', () => {
  it('suggests similar products when the villager can take this one', () => {
    expect(suggestionTypeFor(BASE, [])).toBe('SIMILAR');
    expect(suggestionTypeFor(BASE, ['gluten'])).toBe('SIMILAR');
  });

  it('suggests replacements when it is out of stock', () => {
    const out = { ...BASE, stock: { status: 'OUT_OF_STOCK' } } as typeof BASE;
    expect(suggestionTypeFor(out, [])).toBe('REPLACE');
  });

  it('suggests replacements when it contains a declared allergen', () => {
    expect(suggestionTypeFor(BASE, ['milk'])).toBe('REPLACE');
  });

  it('treats unknown allergens as unsafe only for a villager who declared some', () => {
    const unknown = { ...BASE, allergens: [], allergenStatus: 'UNKNOWN' } as typeof BASE;
    expect(suggestionTypeFor(unknown, [])).toBe('SIMILAR');
    expect(suggestionTypeFor(unknown, ['eggs'])).toBe('REPLACE');
  });
});
