import { describe, expect, it } from 'vitest';
import {
  assertColumns,
  categoryPath,
  parseAllergens,
  parseCatalogRow,
  parseList,
  parseNutriScore,
  parseNutrition,
  slugify,
  toCents,
  type CsvRow,
} from './parse.js';

function row(overrides: Partial<CsvRow> = {}): CsvRow {
  return {
    id: 'FS-0001',
    name: 'Baguette 1 piece',
    brand: 'Coral Bay',
    category: 'Food',
    subcategory: 'Bakery',
    description: 'A baguette.',
    size: '1',
    unit: 'piece',
    price_bells: '173',
    unit_price_bells: '173.0',
    unit_price_basis: 'per piece',
    labels: 'vegan',
    allergens: 'gluten',
    stock: '59',
    energy_kcal: '288',
    fat_g: '1.5',
    saturated_fat_g: '',
    sugars_g: '',
    salt_g: '',
    protein_g: '',
    fiber_g: '',
    nutriscore: 'C',
    ...overrides,
  };
}

describe('parseAllergens', () => {
  it('treats an empty field as UNKNOWN, never as an empty KNOWN list', () => {
    expect(parseAllergens('')).toEqual({ status: 'UNKNOWN', allergens: [], reason: 'empty' });
    expect(parseAllergens('  |  ')).toMatchObject({ status: 'UNKNOWN' });
    expect(parseAllergens(undefined)).toMatchObject({ status: 'UNKNOWN' });
  });

  it('treats an unreadable field as UNKNOWN', () => {
    expect(parseAllergens('gluten|??')).toEqual({
      status: 'UNKNOWN',
      allergens: [],
      reason: 'unreadable',
    });
  });

  it('normalizes a known list', () => {
    expect(parseAllergens(' Eggs | gluten|milk|gluten ')).toEqual({
      status: 'KNOWN',
      allergens: ['eggs', 'gluten', 'milk'],
    });
  });
});

describe('parseCatalogRow', () => {
  it('reads a product sold by the piece', () => {
    const parsed = parseCatalogRow(row());

    expect(parsed.ok && parsed.product).toMatchObject({
      unit: 'PIECE',
      quantity: '1.000',
      priceCents: 17300,
      unitPriceCents: 17300,
      categoryId: 'food-bakery',
      allergenStatus: 'KNOWN',
      allergens: ['gluten'],
      nutriScore: 'C',
      initialStock: 59,
    });
  });

  it('converts grams to a price per kilogram', () => {
    const parsed = parseCatalogRow(
      row({ size: '400', unit: 'g', price_bells: '451', unit_price_bells: '1127.5' }),
    );

    expect(parsed.ok && parsed.product).toMatchObject({
      unit: 'KG',
      quantity: '0.400',
      priceCents: 45100,
      unitPriceCents: 112750,
    });
  });

  it('converts millilitres to a price per litre', () => {
    const parsed = parseCatalogRow(
      row({ size: '750', unit: 'ml', price_bells: '300', unit_price_bells: '400.0' }),
    );

    expect(parsed.ok && parsed.product).toMatchObject({ unit: 'L', unitPriceCents: 40000 });
  });

  it('sets aside a product whose unit cannot be read', () => {
    expect(parseCatalogRow(row({ unit: 'box' }))).toEqual({
      ok: false,
      id: 'FS-0001',
      reason: 'unknown unit "box"',
    });
  });

  it('sets aside a product whose unit price disagrees with the catalog', () => {
    const parsed = parseCatalogRow(row({ size: '400', unit: 'g', unit_price_bells: '173.0' }));

    expect(parsed.ok).toBe(false);
  });

  it('sets aside rows with missing required values', () => {
    expect(parseCatalogRow(row({ id: '' }))).toMatchObject({ ok: false, reason: 'missing id' });
    expect(parseCatalogRow(row({ name: ' ' }))).toMatchObject({
      ok: false,
      reason: 'missing name',
    });
    expect(parseCatalogRow(row({ category: '' }))).toMatchObject({
      ok: false,
      reason: 'missing category',
    });
    expect(parseCatalogRow(row({ price_bells: 'free' }))).toMatchObject({ ok: false });
    expect(parseCatalogRow(row({ size: '0' }))).toMatchObject({ ok: false });
  });

  it('keeps empty optional values empty', () => {
    const parsed = parseCatalogRow(
      row({
        description: '',
        brand: '',
        nutriscore: '',
        stock: '',
        allergens: '',
        energy_kcal: '',
        fat_g: '',
      }),
    );

    expect(parsed.ok && parsed.product).toMatchObject({
      description: null,
      brand: null,
      nutriScore: null,
      nutrition: null,
      initialStock: null,
      allergenStatus: 'UNKNOWN',
    });
    expect(parsed.ok && parsed.allergenIssue).toBe('empty');
  });
});

describe('helpers', () => {
  it('slugifies names', () => {
    expect(slugify('Dairy & Eggs')).toBe('dairy-eggs');
    expect(slugify('  Crème brûlée ')).toBe('creme-brulee');
  });

  it('builds the category path', () => {
    expect(categoryPath('Food', 'Bakery')).toEqual([
      { id: 'food', name: 'Food', parentId: null },
      { id: 'food-bakery', name: 'Bakery', parentId: 'food' },
    ]);
    expect(categoryPath('Baby', 'Baby')).toEqual([{ id: 'baby', name: 'Baby', parentId: null }]);
  });

  it('parses lists, scores, amounts and nutrition', () => {
    expect(parseList('gluten_free| Vegan ')).toEqual(['gluten_free', 'vegan']);
    expect(parseList(undefined)).toEqual([]);
    expect(parseNutriScore('b')).toBe('B');
    expect(parseNutriScore('F')).toBeNull();
    expect(toCents('12.345')).toBe(1235);
    expect(toCents('-1')).toBeNull();
    expect(parseNutrition(row({ fat_g: 'n/a' }))).toEqual({ energyKcal: 288 });
  });

  it('rejects a CSV that misses a required column', () => {
    expect(() => assertColumns('x.csv', ['id', 'name'], ['id', 'price'])).toThrow(
      /missing column\(s\) price/,
    );
    expect(() => assertColumns('x.csv', ['id', 'price'], ['id', 'price'])).not.toThrow();
  });
});
