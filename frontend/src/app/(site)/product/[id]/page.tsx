import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductDetails, readProduct } from '@/features/catalog/product-details';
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
    <Suspense fallback={<StatusMessage>Loading the product…</StatusMessage>}>
      <ProductDetails params={params} />
    </Suspense>
  );
}
