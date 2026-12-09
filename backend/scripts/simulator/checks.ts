// The food safety check of the simulator: a villager who declared allergens is never shown a
// product that holds one of them, nor a product whose allergens are unknown (allergenFilter in
// products.service.ts). Every list the simulator reads goes through it (docs/SIMULATOR.md).

/** What the simulator needs to know about a product it was shown. */
export type ShownProduct = { id: string; allergens: string[]; allergenStatus: 'KNOWN' | 'UNKNOWN' };

/** One product shown against the villager's allergens. */
export type Violation = { villager: string; list: string; productId: string; reason: string };

/** The products of a list that break the declared allergens, with the reason. */
export function allergenViolations(
  declared: string[],
  products: ShownProduct[],
): { productId: string; reason: string }[] {
  if (declared.length === 0) return [];
  return products.flatMap((product) => {
    if (product.allergenStatus !== 'KNOWN') {
      return [{ productId: product.id, reason: 'allergens unknown' }];
    }
    const found = product.allergens.filter((allergen) => declared.includes(allergen));
    return found.length > 0
      ? [{ productId: product.id, reason: `contains ${found.join(', ')}` }]
      : [];
  });
}
