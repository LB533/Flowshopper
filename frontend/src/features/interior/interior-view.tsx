'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { CartBadge, formatItemCount } from '@/features/cart/cart-badge';
import { useCartCount } from '@/features/cart/cart-store';
import { isOpenAir, type IslandVariant, type Place } from '@/features/island/places';
import { CampfireScene } from './campfire-scene';
import { SalonScene } from './salon-scene';
import { StandScene } from './stand-scene';

// Framing of the scenery: the whole drawing on desktop, cropped around the middle on the phone
// and, a little less, on the open foldable (SPEC § 7).
const SALON_VIEW_BOX: Record<IslandVariant, string | undefined> = {
  desktop: undefined,
  foldable: '180 0 720 900',
  phone: '300 0 416 900',
};
const STAND_VIEW_BOX: Record<IslandVariant, string | undefined> = {
  desktop: undefined,
  foldable: '300 0 643 804',
  phone: '350 0 371 804',
};
const CAMPFIRE_VIEW_BOX: Record<IslandVariant, string | undefined> = {
  desktop: undefined,
  foldable: '398 0 643 804',
  phone: '535 0 371 804',
};

type InteriorViewProps = {
  place: Place;
  /** Image of the island now shown: picks the framing of the scenery (SPEC § 7). */
  variant: IslandVariant;
  /** true after a click on the island: fade in and take the focus; false for a direct link. */
  isEntering: boolean;
  /** The person asked for less motion: the scenery stays still (the campfire's flames). */
  isMotionReduced: boolean;
  /** The products of the place, read on the server by the place's page (none for Our story). */
  products: ReactNode;
  onExit: () => void;
};

/**
 * Inside a place: the scenery covers the screen, the products are in front. On desktop they take
 * the whole screen, centred, like the product listing of an online store, in a clear glass that
 * lets the scenery show through; on the phone, a sheet from 200 px down (DECISIONS.md "Island home
 * page", point 7, a change from SPEC § 7).
 */
export function InteriorView({
  place,
  variant,
  isEntering,
  isMotionReduced,
  products,
  onExit,
}: InteriorViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cartCount = useCartCount();
  // One leaves a house; one goes back from an open-air place (SPEC § 7).
  const exitLabel = isOpenAir(place.kind) ? 'Back to the island' : 'Leave';

  // Keyboard and screen reader users land on the name of the place they entered.
  useEffect(() => {
    if (isEntering) headingRef.current?.focus({ preventScroll: true });
  }, [isEntering]);

  return (
    <section
      aria-labelledby="place-title"
      // The wall colour tints the product thumbnails.
      style={{ '--place-wall': place.wall } as CSSProperties}
      className={`absolute inset-0 overflow-hidden text-island-ink ${
        // Behind the scenery while it draws: the night sky at the campfire, a warm room elsewhere.
        place.kind === 'campfire' ? 'bg-island-dusk' : 'bg-island-room'
      } ${
        // Fade with a slight scale; a 200 ms fade only with reduced motion (globals.css).
        isEntering ? 'island-reduced-fade animate-island-enter' : ''
      }`}
    >
      <div aria-hidden="true" className="absolute inset-0">
        {place.kind === 'stall' && <StandScene viewBox={STAND_VIEW_BOX[variant]} />}
        {place.kind === 'campfire' && (
          <CampfireScene viewBox={CAMPFIRE_VIEW_BOX[variant]} isAnimated={!isMotionReduced} />
        )}
        {place.kind === 'house' && (
          <SalonScene wall={place.wall} accent={place.accent} viewBox={SALON_VIEW_BOX[variant]} />
        )}
      </div>

      {/* Phone: glass buttons at the top, over the scenery. */}
      <div className="absolute inset-x-2.75 top-2.75 hidden items-center justify-between phone:flex">
        <button
          type="button"
          onClick={onExit}
          aria-label="Back to the island"
          className="h-island-target cursor-pointer rounded-island-control px-3 font-display text-island-ui font-medium island-glass"
        >
          <span aria-hidden="true">← Island</span>
        </button>
        <CartBadge look="glass" />
      </div>

      {/* The panel scrolls if needed. The full-screen wrapper lets clicks through, so the phone
          buttons above stay usable. */}
      <div className="pointer-events-none absolute inset-0 flex items-start justify-center p-6 phone:px-2.25 phone:pt-44.5 phone:pb-2.25">
        <div className="pointer-events-auto no-scrollbar flex h-full w-full max-w-7xl flex-col gap-3 overflow-y-auto rounded-island-panel px-6 pt-6 pb-5.25 island-glass-clear phone:animate-island-sheet phone:gap-0 phone:rounded-island-sheet phone:px-3.5 phone:pt-2.25 phone:pb-4.5">
          {/* Phone: handle of the sheet. */}
          <div
            aria-hidden="true"
            className="mx-auto mb-3 hidden h-1 w-9 shrink-0 rounded-full bg-island-ink/20 phone:block"
          />

          {/* Header of the place, on its own glass so the text keeps its contrast. */}
          <header className="flex shrink-0 flex-col gap-2 rounded-island-card px-5 py-4 island-glass phone:mb-3 phone:px-4 phone:py-3">
            <div className="flex items-center justify-between gap-3.5">
              <h1
                id="place-title"
                ref={headingRef}
                tabIndex={-1}
                className="font-display text-island-title font-semibold tracking-tight phone:text-island-title-sm"
              >
                {place.name}
              </h1>
              <button
                type="button"
                onClick={onExit}
                className="h-island-target shrink-0 cursor-pointer rounded-island-control px-4 font-display text-island-ui font-medium whitespace-nowrap island-soft-button phone:hidden"
              >
                <span aria-hidden="true">← </span>
                {exitLabel}
              </button>
            </div>

            <p className="text-island-ui leading-relaxed text-island-ink-soft phone:text-island-label">
              {place.intro}
            </p>
          </header>

          {place.isShop && products}

          {/* Announced when "Add" changes it; shown on desktop only, like the mockup. */}
          <p
            role="status"
            className="self-start rounded-full px-3 py-1 text-island-note font-medium text-island-ink-soft island-glass phone:sr-only"
          >
            Cart: {formatItemCount(cartCount)}
          </p>
        </div>
      </div>
    </section>
  );
}
