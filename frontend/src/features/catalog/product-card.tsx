import Link from 'next/link';
import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import { CompareToggle } from '@/features/compare/compare-toggle';
import type { ViewSource } from '@/features/recommendations/view-source';
import { formatBells, formatUnitPrice } from '@/lib/format';
import type { CatalogProduct } from './catalog.schemas';
import { allergenText, stockText } from './product-text';

type ProductCardProps = {
  product: CatalogProduct;
  /** Where the card is shown, sent with the view of the product's page. */
  from: Exclude<ViewSource, 'direct'>;
};

/** Address of the page of a product; `from` says where the link was (see `view-source.ts`). */
export function productPath(productId: string, from?: Exclude<ViewSource, 'direct'>): string {
  const path = `/product/${encodeURIComponent(productId)}`;
  return from ? `${path}?from=${from}` : path;
}

/**
 * Product card of the island's places (SPEC § 4): white card, 120 px thumbnail fading from white
 * to the wall colour of the place (`--place-wall`, set by the interior), the name (a link to the
 * product page), the price and the price per kg, litre or piece, the allergens, and "Add".
 */
export function ProductCard({ product, from }: ProductCardProps) {
  const isOutOfStock = product.stock.status === 'OUT_OF_STOCK';

  return (
    <article className="flex flex-col gap-2 rounded-island-card bg-white px-2 pt-2 pb-2.25 shadow-island-card phone:gap-1.5 phone:bg-white/88">
      {/* The catalog has no photos yet: the kit's placeholder, hidden from screen readers. */}
      <div
        aria-hidden="true"
        className="flex aspect-4/3 items-center justify-center rounded-island-control bg-linear-160 from-white to-(--place-wall) text-island-caption font-medium text-island-ink-soft"
      >
        [Photo]
      </div>
      <h3 className="font-display text-island-ui font-medium">
        {/* The whole line is the link: a target of 44 px at least. */}
        <Link
          href={productPath(product.id, from)}
          className="flex min-h-island-target items-center rounded-island-control px-1 underline-offset-2 hover:underline"
        >
          {product.name}
        </Link>
      </h3>
      <p className="px-1 font-display text-island-ui font-semibold">
        {formatBells(product.priceCents)}
      </p>
      <p className="px-1 text-island-caption text-island-ink-soft">
        {formatUnitPrice(product.unitPriceCents, product.unit)}
      </p>
      <p className="px-1 text-island-caption text-island-ink-soft">{allergenText(product)}</p>
      {product.stock.status !== 'IN_STOCK' && (
        <p className="px-1 text-island-caption font-medium text-island-ink">
          {stockText(product.stock)}
        </p>
      )}
      {/* Nothing to add when the stock is empty: the line above says why. */}
      {/* mt-auto: the buttons of a row line up at the bottom of the cards. */}
      {!isOutOfStock && (
        <div className="mt-auto flex flex-col gap-1.5 pt-1">
          <AddToCartButton productId={product.id} productName={product.name} />
          {/* Side by side with one or two others (#30). */}
          <CompareToggle productId={product.id} productName={product.name} />
        </div>
      )}
    </article>
  );
}
