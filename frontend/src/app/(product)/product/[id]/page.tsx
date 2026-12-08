import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductDetails, ProductPanel, readProduct } from '@/features/catalog/product-details';
import { StatusMessage } from '@/ui/status-message';

// Title of the tab: the product's name once read (it streams with the page).
export async function generateMetadata({ params }: PageProps<'/product/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const product = await readProduct(id);
  return { title: product.success ? product.data.name : 'Product' };
}

// The page of one product of the catalog.
export default function ProductPage({ params }: PageProps<'/product/[id]'>) {
  return (
    <Suspense
      fallback={
        <ProductPanel>
          <div className="rounded-island-card bg-white px-5 py-4 shadow-island-card">
            <StatusMessage surface="light">Loading the product…</StatusMessage>
          </div>
        </ProductPanel>
      }
    >
      <ProductDetails params={params} />
    </Suspense>
  );
}
