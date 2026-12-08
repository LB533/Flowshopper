import type { CatalogProduct, StockStatus } from './catalog.schemas';

// Words the store uses for what the site server gives as codes. Plain, calm sentences: no
// pressure on a low stock (CODING.md § 7).

/** "In stock", "3 left", "Out of stock". */
export function stockText(stock: StockStatus): string {
  switch (stock.status) {
    case 'IN_STOCK':
      return 'In stock';
    case 'LOW':
      return `${stock.remaining} left`;
    case 'OUT_OF_STOCK':
      return 'Out of stock';
  }
}

/**
 * What the store knows of the allergens. An UNKNOWN status is never shown as "no allergen": the
 * list is empty because nobody knows (CONTRACT.md § 3).
 */
export function allergenText(
  product: Pick<CatalogProduct, 'allergens' | 'allergenStatus'>,
): string {
  if (product.allergenStatus === 'UNKNOWN') return 'Allergens not known';
  if (product.allergens.length === 0) return 'No allergens';
  return `Contains: ${product.allergens.join(', ')}`;
}

/** A label of the catalog in words: "gluten_free" → "gluten free". */
export function labelText(label: string): string {
  return label.replaceAll('_', ' ');
}

// Nutrition values the catalog gives, per 100 g or 100 ml, in the order of a food label.
const NUTRIENTS: { key: string; name: string; unit: string }[] = [
  { key: 'energyKcal', name: 'Energy', unit: 'kcal' },
  { key: 'fatG', name: 'Fat', unit: 'g' },
  { key: 'saturatedFatG', name: 'of which saturates', unit: 'g' },
  { key: 'sugarsG', name: 'Sugars', unit: 'g' },
  { key: 'fiberG', name: 'Fibre', unit: 'g' },
  { key: 'proteinG', name: 'Protein', unit: 'g' },
  { key: 'saltG', name: 'Salt', unit: 'g' },
];

/**
 * The rows of the nutrition table: the known values that are numbers, in label order. A value
 * the store does not know how to name is left out rather than shown as a raw code.
 */
export function nutritionRows(
  nutrition: Record<string, unknown> | null,
): { name: string; value: string }[] {
  if (!nutrition) return [];
  return NUTRIENTS.flatMap(({ key, name, unit }) => {
    const value = nutrition[key];
    return typeof value === 'number' ? [{ name, value: `${value} ${unit}` }] : [];
  });
}
