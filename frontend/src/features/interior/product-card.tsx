import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import type { Product } from '@/features/catalog/products';

type ProductCardProps = {
  product: Product;
};

/** "12,50 €"; the [PRICE] placeholder while the price is not set. */
export function formatPrice(priceCents: number | null): string {
  if (priceCents === null) return '[PRICE] €';
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(
    priceCents / 100,
  );
}

/**
 * Product card of the interiors (SPEC § 4): white card, 120 px thumbnail fading from white to the
 * wall colour of the place (`--place-wall`, set by the interior), name, price, "Add".
 */
export function ProductCard({ product }: ProductCardProps) {
  return (
    <article className="flex flex-col gap-2 rounded-island-card bg-white px-2 pt-2 pb-2.25 shadow-island-card phone:gap-1.5 phone:bg-white/88">
      <div className="flex h-27 items-center justify-center rounded-island-control bg-linear-160 from-white to-(--place-wall) text-island-caption font-medium text-island-ink-soft">
        [Photo]
      </div>
      <h2 className="px-1 font-display text-island-ui font-medium">{product.name}</h2>
      <p className="px-1 font-display text-island-ui font-semibold">
        {formatPrice(product.priceCents)}
      </p>
      <AddToCartButton productId={product.id} productName={product.name} />
    </article>
  );
}
