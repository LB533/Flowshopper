import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import { placeOfCategory, placePath } from '@/features/island/places';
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

/**
 * The page of a product: what it is, its price, what it contains and whether it is in stock. A
 * product that does not exist gives the "not found" page; a server that does not answer, a
 * message and "Try again".
 */
export async function ProductDetails({ params }: ProductDetailsProps) {
  // Read at every request, never at build time.
  await connection();
  const { id } = await params;
  const result = await readProduct(id);

  if (!result.success) {
    if (result.code === 404) notFound();
    return (
      <>
        <h1 className="text-3xl font-bold">Product</h1>
        <StatusMessage tone="danger">
          This product cannot be shown right now. The store is having trouble reaching its server.
        </StatusMessage>
        <RetryButton className="self-start rounded-lg border border-current px-4" />
      </>
    );
  }
  return <ProductView product={result.data} />;
}

// The product itself.
function ProductView({ product }: { product: Product }) {
  const place = placeOfCategory(product.category.id);
  const nutrition = nutritionRows(product.nutrition);

  return (
    <>
      {/* Back to the place of the island that shows this product, or to the island. */}
      <Link
        href={place ? placePath(place.slug) : '/'}
        className="flex min-h-target items-center self-start underline underline-offset-4"
      >
        <span aria-hidden="true">←&nbsp;</span>
        {place ? `Back to ${place.name}` : 'Back to the island'}
      </Link>

      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{product.name}</h1>
        <p className="text-muted">
          {[product.brand, formatQuantity(product.quantity, product.unit), product.category.name]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-2xl font-semibold">{formatBells(product.priceCents)}</p>
        <p className="text-muted">{formatUnitPrice(product.unitPriceCents, product.unit)}</p>
        <p>{stockText(product.stock)}</p>
      </div>

      {/* Nothing to add when the stock is empty: the line above says why. */}
      {product.stock.status !== 'OUT_OF_STOCK' && (
        // A column, so the button takes the full width of it, like on the cards.
        <div className="flex max-w-xs flex-col">
          <AddToCartButton productId={product.id} productName={product.name} />
        </div>
      )}

      {product.description && <p>{product.description}</p>}

      <section aria-labelledby="allergens" className="flex flex-col gap-1">
        <h2 id="allergens" className="text-xl font-semibold">
          Allergens
        </h2>
        <p>{allergenText(product)}</p>
      </section>

      {product.labels.length > 0 && (
        <section aria-labelledby="labels" className="flex flex-col gap-1">
          <h2 id="labels" className="text-xl font-semibold">
            Labels
          </h2>
          <p>{product.labels.map(labelText).join(', ')}</p>
        </section>
      )}

      <section aria-labelledby="nutrition" className="flex flex-col gap-2">
        <h2 id="nutrition" className="text-xl font-semibold">
          Nutrition
        </h2>
        {/* In words, never by colour alone. */}
        <p>Nutri-Score: {product.nutriScore ?? 'not given'}</p>
        {nutrition.length > 0 ? (
          <table className="w-full max-w-md text-left">
            <caption className="text-left text-muted">
              Per 100 {product.unit === 'L' ? 'ml' : 'g'}
            </caption>
            <tbody>
              {nutrition.map((row) => (
                <tr key={row.name} className="border-b border-current/20">
                  <th scope="row" className="py-1 font-normal">
                    {row.name}
                  </th>
                  <td className="py-1 text-right">{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>The catalog gives no nutrition values for this product.</p>
        )}
      </section>
    </>
  );
}
