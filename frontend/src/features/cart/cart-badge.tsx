'use client';

import { useCartCount } from './cart-store';

type CartBadgeProps = {
  /** "action": dark button colour (island bars); "glass": frosted glass (phone interiors). */
  look: 'action' | 'glass';
};

/** "1 item" / "3 items". */
export function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/**
 * Cart counter of every bar: "Cart · N" on desktop, a bag icon and N on the phone island bar.
 * The cart page is not built yet (SPEC § 8), so this shows the count and is not clickable.
 */
export function CartBadge({ look }: CartBadgeProps) {
  const count = useCartCount();
  const colours =
    look === 'action' ? 'bg-island-action text-island-on-action' : 'island-glass text-island-ink';

  return (
    <p
      className={`flex h-island-target min-w-island-target shrink-0 items-center justify-center gap-1.5 rounded-island-button px-3.5 font-display text-island-ui font-medium whitespace-nowrap ${colours}`}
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
    </p>
  );
}
