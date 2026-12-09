import type { ProductDetails } from '@/features/catalog/catalog.schemas';

type Fit = Pick<ProductDetails, 'stock' | 'allergens' | 'allergenStatus'>;

/**
 * Which list goes under a product (#39): REPLACE when the villager cannot take it, SIMILAR
 * otherwise. They cannot take it when it is out of stock, contains an allergen they declared,
 * or has unknown allergens while they declared some (unknown is never "safe").
 */
export function suggestionTypeFor(
  product: Fit,
  declared: readonly string[],
): 'SIMILAR' | 'REPLACE' {
  if (product.stock.status === 'OUT_OF_STOCK') return 'REPLACE';
  if (declared.length === 0) return 'SIMILAR';
  if (product.allergenStatus === 'UNKNOWN') return 'REPLACE';
  return product.allergens.some((allergen) => declared.includes(allergen)) ? 'REPLACE' : 'SIMILAR';
}
