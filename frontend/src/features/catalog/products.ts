// Placeholder products from the design kit, until the catalog API is read by the store.
export type Product = {
  id: string;
  placeSlug: string;
  name: string;
  /** Price in cents; null = not set yet (shown as the [PRICE] placeholder). */
  priceCents: number | null;
};

/** `count` placeholder products ("Product 1", "Product 2"…) for one place. */
function placeholderProducts(placeSlug: string, count: number): Product[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${placeSlug}-${index + 1}`,
    placeSlug,
    name: `Product ${index + 1}`,
    priceCents: null,
  }));
}

export const PRODUCTS: Product[] = [
  ...placeholderProducts('new-arrivals', 4),
  ...placeholderProducts('category-1', 4),
  ...placeholderProducts('market', 4),
  ...placeholderProducts('category-2', 4),
  ...placeholderProducts('category-3', 4),
];

/** The products shown in one place. */
export function productsFor(placeSlug: string): Product[] {
  return PRODUCTS.filter((product) => product.placeSlug === placeSlug);
}
