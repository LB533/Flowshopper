import Link from 'next/link';
import { ProductPanel } from '@/features/catalog/product-details';

// A product that does not exist, or no longer (removed from the catalog).
export default function ProductNotFound() {
  return (
    <ProductPanel>
      <div className="flex flex-col items-start gap-3 rounded-island-card bg-white px-5 py-4 shadow-island-card">
        <h1 className="font-display text-island-title font-semibold phone:text-island-title-sm">
          Product not found
        </h1>
        <p className="text-island-ui">This product does not exist or is no longer sold.</p>
        <Link
          href="/"
          className="flex h-island-target items-center rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action"
        >
          Back to the island
        </Link>
      </div>
    </ProductPanel>
  );
}
