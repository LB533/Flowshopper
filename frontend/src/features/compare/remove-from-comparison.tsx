'use client';

import { useRouter } from 'next/navigation';
import { comparePath } from './compare-logic';
import { setCompared } from './compare-store';

type RemoveProps = { productId: string; productName: string; ids: string[] };

/** Takes a product out of the comparison: the page and the choice of the lists follow. */
export function RemoveFromComparison({ productId, productName, ids }: RemoveProps) {
  const router = useRouter();

  function handleRemove() {
    const rest = ids.filter((id) => id !== productId);
    setCompared(rest);
    router.replace(comparePath(rest));
  }

  return (
    <button
      type="button"
      onClick={handleRemove}
      aria-label={`Remove ${productName} from the comparison`}
      className="flex min-h-island-target cursor-pointer items-center rounded-island-button px-3 font-display text-island-caption font-medium island-soft-button"
    >
      Remove
    </button>
  );
}
