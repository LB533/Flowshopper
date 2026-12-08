import { Suspense } from 'react';
import type { ProductDetails } from '@/features/catalog/catalog.schemas';
import { readPreferences } from '@/features/preferences/read-preferences';
import { readRecoList } from './read-recommendations';
import { RecoList } from './reco-list';
import { suggestionTypeFor } from './suggestion-type';

/**
 * Under a product's details (#39): "Replace with…" when the villager cannot take this product
 * (out of stock, or not safe for their declared allergens), otherwise "You might also like…".
 * Read after the product itself, so the page never waits for the suggestions; nothing shows when
 * there is nothing to suggest.
 */
export function ProductSuggestions({ product }: { product: ProductDetails }) {
  return (
    <Suspense fallback={null}>
      <ProductSuggestionsList product={product} />
    </Suspense>
  );
}

async function ProductSuggestionsList({ product }: { product: ProductDetails }) {
  // A visitor (401) or a failed read: no declared allergens, so only the stock decides.
  const preferences = await readPreferences();
  const declared = preferences.success ? preferences.data.allergens : [];
  const type = suggestionTypeFor(product, declared);
  const list = await readRecoList(type, { productId: product.id });
  if (!list) return null;

  return (
    <div className="rounded-island-card bg-island-room px-5 py-4 phone:px-3">
      <RecoList
        list={list}
        title={type === 'REPLACE' ? 'Replace with…' : 'You might also like…'}
        level={2}
      />
    </div>
  );
}
