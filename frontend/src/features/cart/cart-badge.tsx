'use client';

import Link from 'next/link';
import { useCartCount } from './cart-store';

type CartBadgeProps = {
  /**
   * "action": a dark round button, beside the round menu of every bar; "glass": frosted glass
   * (phone interiors).
   */
  look: 'action' | 'glass';
  /** On the cart page itself (its layout says so: no pathname hook, which blocks prerendering). */
  isCurrentPage?: boolean;
};

const LOOKS = {
  action:
    'h-12 min-w-12 rounded-full bg-island-action px-3.5 font-display text-island-ui font-medium text-island-on-action shadow-island-chip',
  glass:
    'h-island-target min-w-island-target rounded-island-button px-3.5 font-display text-island-ui font-medium text-island-ink island-glass',
} as const;

/** "1 item" / "3 items". */
export function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/**
 * Cart counter of every bar, a link to the cart page (#107): a round button with a bag and N
 * beside the menu; "Cart · N" in the glass of the phone interiors.
 */
export function CartBadge({ look, isCurrentPage = false }: CartBadgeProps) {
  const count = useCartCount();

  return (
    <Link
      href="/cart"
      aria-current={isCurrentPage ? 'page' : undefined}
      className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap ${LOOKS[look]}`}
    >
      <span className="sr-only">Cart: {formatItemCount(count)}</span>
      {look === 'glass' ? (
        <span aria-hidden="true">Cart · {count}</span>
      ) : (
        // A bag and N: the words are for screen readers, above.
        <span aria-hidden="true" className="flex items-center gap-1.5">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M5 8h14l-1.5 12h-11z" />
            <path d="M9 8a3 3 0 0 1 6 0" />
          </svg>
          {count}
        </span>
      )}
    </Link>
  );
}
