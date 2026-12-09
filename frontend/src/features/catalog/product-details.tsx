import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { cache, type CSSProperties, type ReactNode } from 'react';
import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import { placeOfCategory, placePath } from '@/features/island/places';
import { ProductViewed } from '@/features/recommendations/browsing-events';
import { ProductSuggestions } from '@/features/recommendations/product-suggestions';
import { apiGet } from '@/lib/api/server';
import { formatBells, formatQuantity, formatUnitPrice } from '@/lib/format';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import { productDetailsSchema, type ProductDetails as Product } from './catalog.schemas';
import { allergenText, labelText, nutritionRows, stockText } from './product-text';

/**
 * Reads one product. Shared by the page and its title: `cache` makes it one request to the site
 * server per page view.
 */
export const readProduct = cache(async (id: string) =>
  apiGet(`/products/${encodeURIComponent(id)}`, productDetailsSchema),
);

type ProductDetailsProps = {
  params: Promise<{ id: string }>;
};

/** The glass panel of the page, over the blurred island; the text sits on its white cards. */
export function ProductPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-island-panel px-5 pt-5 pb-5 island-glass-clear phone:rounded-island-sheet phone:px-2.25 phone:pt-2.25">
      {children}
    </div>
  );
}

const CARD = 'rounded-island-card bg-white px-5 py-4 shadow-island-card';
const CARD_TITLE = 'mb-2 font-display text-island-lead font-semibold';
const BACK_LINK =
  'flex h-island-target items-center self-start rounded-full px-4 font-display text-island-ui font-medium island-soft-button';

/**
 * The page of a product, in the island's look (DECISIONS.md "Round menu"): what it is, its price,
 * what it contains and whether it is in stock. A product that does not exist gives the "not
 * found" page; a server that does not answer, a message and "Try again".
 */
export async function ProductDetails({ params }: ProductDetailsProps) {
  // Read at every request, never at build time.
  await connection();
  const { id } = await params;
  const result = await readProduct(id);

  if (!result.success) {
    if (result.code === 404) notFound();
    return (
      <ProductPanel>
        <div className={`${CARD} flex flex-col items-start gap-3`}>
          <h1 className="font-display text-island-title font-semibold phone:text-island-title-sm">
            Product
          </h1>
          <StatusMessage surface="light" tone="danger">
            This product cannot be shown right now. The store is having trouble reaching its server.
          </StatusMessage>
          <RetryButton className="rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action" />
        </div>
      </ProductPanel>
    );
  }
  return <ProductView product={result.data} />;
}

// The product itself.
function ProductView({ product }: { product: Product }) {
  const place = placeOfCategory(product.category.id);
  const nutrition = nutritionRows(product.nutrition);

  return (
    <ProductPanel>
      <ProductViewed productId={product.id} />
      {/* Back to the place of the island that shows this product, or to the island. */}
      <Link href={place ? placePath(place.slug) : '/'} className={BACK_LINK}>
        <span aria-hidden="true">←&nbsp;</span>
        {place ? `Back to ${place.name}` : 'Back to the island'}
      </Link>

      <article
        aria-labelledby="product-name"
        // The thumbnail fades to the wall colour of the product's place, like on its card.
        style={{ '--place-wall': place?.wall ?? 'var(--island-veil-light)' } as CSSProperties}
        className={`${CARD} grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 p-5 phone:grid-cols-1 phone:gap-4 phone:p-4`}
      >
        {/* The catalog has no photos yet: the kit's placeholder, hidden from screen readers. */}
        <div
          aria-hidden="true"
          className="flex aspect-4/3 items-center justify-center self-start rounded-island-control bg-linear-160 from-white to-(--place-wall) text-island-label font-medium text-island-ink-soft"
        >
          [Photo]
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h1
              id="product-name"
              className="font-display text-island-title font-semibold tracking-tight phone:text-island-title-sm"
            >
              {product.name}
            </h1>
            <p className="text-island-ui text-island-ink-soft">
              {[
                product.brand,
                formatQuantity(product.quantity, product.unit),
                product.category.name,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <div className="flex flex-col gap-0.5">
            <p className="font-display text-island-title-sm font-semibold">
              {formatBells(product.priceCents)}
            </p>
            <p className="text-island-ui text-island-ink-soft">
              {formatUnitPrice(product.unitPriceCents, product.unit)}
            </p>
            <p className="text-island-ui font-medium">{stockText(product.stock)}</p>
          </div>

          {/* Nothing to add when the stock is empty: the line above says why. */}
          {product.stock.status !== 'OUT_OF_STOCK' && (
            // A column, so the button takes the full width of it, like on the cards.
            <div className="flex max-w-xs flex-col">
              <AddToCartButton productId={product.id} productName={product.name} />
            </div>
          )}

          {product.description && (
            <p className="text-island-ui leading-relaxed">{product.description}</p>
          )}
        </div>
      </article>

      <div className="grid grid-cols-2 items-start gap-3 phone:grid-cols-1">
        <div className="flex flex-col gap-3">
          <section aria-labelledby="allergens" className={CARD}>
            <h2 id="allergens" className={CARD_TITLE}>
              Allergens
            </h2>
            <p className="text-island-ui">{allergenText(product)}</p>
          </section>

          {product.labels.length > 0 && (
            <section aria-labelledby="labels" className={CARD}>
              <h2 id="labels" className={CARD_TITLE}>
                Labels
              </h2>
              <ul className="flex flex-wrap gap-2">
                {product.labels.map((label) => (
                  <li
                    key={label}
                    className="rounded-full bg-island-veil-light px-3 py-1 text-island-label font-medium first-letter:uppercase"
                  >
                    {labelText(label)}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section aria-labelledby="nutrition" className={CARD}>
          <h2 id="nutrition" className={CARD_TITLE}>
            Nutrition
          </h2>
          {/* In words, never by colour alone. */}
          <p className="text-island-ui font-medium">
            Nutri-Score: {product.nutriScore ?? 'not given'}
          </p>
          {nutrition.length > 0 ? (
            <table className="mt-2 w-full text-left text-island-ui">
              <caption className="text-left text-island-label text-island-ink-soft">
                Per 100 {product.unit === 'L' ? 'ml' : 'g'}
              </caption>
              <tbody>
                {nutrition.map((row) => (
                  <tr key={row.name} className="border-b border-island-ink/15">
                    <th scope="row" className="py-1.5 font-normal">
                      {row.name}
                    </th>
                    <td className="py-1.5 text-right">{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-1 text-island-ui">
              The catalog gives no nutrition values for this product.
            </p>
          )}
        </section>
      </div>

      {/* Suggestions (#39): streamed after the product, absent when there are none. */}
      <ProductSuggestions product={product} />
    </ProductPanel>
  );
}
