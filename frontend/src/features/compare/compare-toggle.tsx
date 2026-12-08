'use client';

import { useState } from 'react';
import { MAX_COMPARED } from './compare-logic';
import { toggleCompared, useCompared } from './compare-store';

type CompareToggleProps = { productId: string; productName: string };

/** "Compare" on a product card: a toggle button, pressed when the product is chosen. */
export function CompareToggle({ productId, productName }: CompareToggleProps) {
  const isChosen = useCompared().includes(productId);
  const [isRefused, setIsRefused] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-pressed={isChosen}
        aria-label={`Compare ${productName}`}
        onClick={() => setIsRefused(!toggleCompared(productId))}
        className="flex min-h-island-target cursor-pointer items-center justify-center gap-1.5 rounded-island-button px-3 font-display text-island-caption font-medium island-soft-button aria-pressed:bg-island-ink aria-pressed:text-white"
      >
        {/* The text stays "Compare" (it is in the name); pressed, the button is dark with a tick. */}
        <span aria-hidden="true">{isChosen ? '✓' : '+'}</span>
        Compare
      </button>
      {isRefused && (
        <p role="status" className="px-1 text-island-caption font-medium text-island-ink">
          You can compare {MAX_COMPARED} products at most. Take one out first.
        </p>
      )}
    </>
  );
}
