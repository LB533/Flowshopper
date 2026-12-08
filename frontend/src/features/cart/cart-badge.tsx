'use client';

import Link from 'next/link';
import { useCartCount } from './cart-store';

type CartBadgeProps = {
  /**
   * "action": dark button colour (island bars); "glass": frosted glass (phone interiors);
   * "site": the header of the other pages.
   */
  look: 'action' | 'glass' | 'site';
  /** On the cart page itself (its layout says so: no pathname hook, which blocks prerendering). */
  isCurrentPage?: boolean;
};

const LOOKS = {
  action:
    'h-island-target min-w-island-target rounded-island-button bg-island-action px-3.5 font-display text-island-ui font-medium text-island-on-action',
  glass:
    'h-island-target min-w-island-target rounded-island-button px-3.5 font-display text-island-ui font-medium text-island-ink island-glass',
  site: 'min-h-target min-w-target rounded-lg px-3 font-medium underline-offset-2 hover:underline',
} as const;

/** "1 item" / "3 items". */
export function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/**
 * Cart counter of every bar, a link to the cart page (#107): "Cart · N" on desktop, a bag icon
 * and N on the phone island bar.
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
      {/* Desktop, and the phone interiors: "Cart · N". */}
      <span aria-hidden="true" className={look === 'action' ? 'phone:hidden' : undefined}>
        Cart · {count}
      </span>
      {/* Phone island bar: bag icon and N. */}
      {look === 'action' && (
        <span aria-hidden="true" className="hidden items-center gap-1.5 phone:flex">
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
