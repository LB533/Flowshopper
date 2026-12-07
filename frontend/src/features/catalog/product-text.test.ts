import { describe, expect, it } from 'vitest';
import { allergenText, labelText, nutritionRows, stockText } from './product-text';

describe('stockText', () => {
  it('says whether the product is in stock, and how many are left when few are', () => {
    expect(stockText({ status: 'IN_STOCK' })).toBe('In stock');
    expect(stockText({ status: 'LOW', remaining: 3 })).toBe('3 left');
    expect(stockText({ status: 'OUT_OF_STOCK' })).toBe('Out of stock');
  });
});

describe('allergenText', () => {
  it('never says "no allergens" when they are not known', () => {
    expect(allergenText({ allergenStatus: 'UNKNOWN', allergens: [] })).toBe('Allergens not known');
  });

  it('lists the known allergens', () => {
    expect(allergenText({ allergenStatus: 'KNOWN', allergens: ['milk', 'eggs'] })).toBe(
      'Contains: milk, eggs',
    );
  });

  it('says so when the product has no allergen', () => {
    expect(allergenText({ allergenStatus: 'KNOWN', allergens: [] })).toBe('No allergens');
  });
});

describe('nutritionRows', () => {
  it('names the known values in the order of a food label', () => {
    const rows = nutritionRows({ saltG: 1.3, energyKcal: 288, fatG: 1.5 });

    expect(rows).toEqual([
      { name: 'Energy', value: '288 kcal' },
      { name: 'Fat', value: '1.5 g' },
      { name: 'Salt', value: '1.3 g' },
    ]);
  });

  it('leaves out what is not a number or has no name', () => {
    expect(nutritionRows({ fatG: 'high', vitaminZ: 3 })).toEqual([]);
    expect(nutritionRows(null)).toEqual([]);
  });
});

describe('labelText', () => {
  it('writes the codes of the catalog in words', () => {
    expect(labelText('gluten_free')).toBe('gluten free');
    expect(labelText('vegan')).toBe('vegan');
  });
});
