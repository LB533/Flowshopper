import Link from 'next/link';
import { Suspense } from 'react';
import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import type { ProductDetails } from '@/features/catalog/catalog.schemas';
import { readProduct } from '@/features/catalog/product-details';
import { productPath } from '@/features/catalog/product-card';
import { allergenText, stockText } from '@/features/catalog/product-text';
import { formatBells, formatQuantity, formatUnitPrice } from '@/lib/format';
import { StatusMessage } from '@/ui/status-message';
import { parseIds } from './compare-logic';
import { RemoveFromComparison } from './remove-from-comparison';

const CARD = 'rounded-island-card bg-white px-5 py-4 shadow-island-card';

type ComparePageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * 2 or 3 products side by side (#30): price, price per unit, Nutri-Score, allergens and stock,
 * read from the catalog. A data table, with its headers, so a screen reader reads each value
 * with its product and its row.
 */
export function ComparePage({ searchParams }: ComparePageProps) {
  return (
    <div className="flex flex-col gap-3 rounded-island-panel px-5 pt-5 pb-5 island-glass-clear phone:rounded-island-sheet phone:px-2.25 phone:pt-2.25">
      <header className="rounded-island-card px-5 py-4 island-glass phone:px-4 phone:py-3">
        <h1 className="font-display text-island-title font-semibold tracking-tight phone:text-island-title-sm">
          Compare products
        </h1>
      </header>
      <Suspense
        fallback={
          <div className={CARD}>
            <StatusMessage surface="light">Loading the products…</StatusMessage>
          </div>
        }
      >
        <Comparison searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Comparison({ searchParams }: ComparePageProps) {
  const ids = parseIds((await searchParams).ids);
  const results = await Promise.all(ids.map((id) => readProduct(id)));
  const products = results.flatMap((result) => (result.success ? [result.data] : []));
  const missing = results.length - products.length;

  if (products.length < 2) {
    return (
      <div className={`${CARD} flex flex-col items-start gap-3`}>
        <p className="text-island-lead">
          Choose two or three products with &quot;Compare&quot; on their cards, in the places of the
          island or in the search.
        </p>
        <Link
          href="/"
          className="flex h-island-target items-center rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action"
        >
          Browse the island
        </Link>
      </div>
    );
  }

  const shownIds = products.map((product) => product.id);
  return (
    <>
      {missing > 0 && (
        <div className={CARD}>
          <StatusMessage surface="light">
            {missing === 1 ? 'One product' : `${missing} products`} of your choice cannot be shown:{' '}
            {missing === 1 ? 'it is' : 'they are'} no longer in the catalog.
          </StatusMessage>
        </div>
      )}
      {/* Narrow screens scroll the table sideways inside this box, never the page (1.4.10). */}
      <div
        role="region"
        aria-labelledby="compare-caption"
        className={`${CARD} overflow-x-auto px-3 phone:px-2`}
      >
        <table className="w-full min-w-xl border-collapse text-left text-island-ui">
          <caption id="compare-caption" className="px-2 pb-2 text-left text-island-caption">
            {products.length} products side by side
          </caption>
          <thead>
            <tr>
              <td className="w-32" />
              {products.map((product) => (
                <th key={product.id} scope="col" className="px-2 pb-2 align-top font-normal">
                  <Link
                    href={productPath(product.id)}
                    className="flex min-h-island-target items-center font-display font-semibold underline-offset-2 hover:underline"
                  >
                    {product.name}
                  </Link>
                  <RemoveFromComparison
                    productId={product.id}
                    productName={product.name}
                    ids={shownIds}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(({ name, value }) => (
              <tr key={name} className="border-t border-island-ink/15">
                <th scope="row" className="px-2 py-2 align-top font-display font-medium">
                  {name}
                </th>
                {products.map((product) => (
                  <td key={product.id} className="px-2 py-2 align-top">
                    {value(product)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-island-ink/15">
              <th scope="row" className="px-2 py-2 align-top font-display font-medium">
                Cart
              </th>
              {products.map((product) => (
                <td key={product.id} className="px-2 py-2 align-top">
                  {product.stock.status === 'OUT_OF_STOCK' ? (
                    'Out of stock'
                  ) : (
                    <AddToCartButton productId={product.id} productName={product.name} />
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

// The rows of the table: what #30 asks to compare, in words.
const ROWS: { name: string; value: (product: ProductDetails) => string }[] = [
  { name: 'Price', value: (p) => formatBells(p.priceCents) },
  { name: 'Quantity', value: (p) => formatQuantity(p.quantity, p.unit) },
  { name: 'Price per unit', value: (p) => formatUnitPrice(p.unitPriceCents, p.unit) },
  { name: 'Nutri-Score', value: (p) => p.nutriScore ?? 'Not known' },
  { name: 'Allergens', value: (p) => allergenText(p) },
  { name: 'Stock', value: (p) => stockText(p.stock) },
];
