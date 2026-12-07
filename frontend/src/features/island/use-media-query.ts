import { useSyncExternalStore } from 'react';
import { PHONE_IMAGE_QUERY, PHONE_UI_QUERY } from './camera';
import type { IslandVariant } from './places';

/**
 * Whether a CSS media query matches, kept up to date (rotation, resize). False while rendering on
 * the server: the CSS (`phone:` variant, <picture>) already shows the right layout before the
 * JavaScript loads; this hook is only needed for the camera and the SVG framing.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** People who asked their system for less motion get no camera zoom (SPEC § 6). */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

/**
 * The island image of the screen, followed live (resize, rotation, folding or unfolding the
 * phone). "desktop" while rendering on the server: the CSS shows the right image until then.
 */
export function useIslandVariant(): IslandVariant {
  const hasPhoneUi = useMediaQuery(PHONE_UI_QUERY);
  const isPhone = useMediaQuery(PHONE_IMAGE_QUERY);
  if (isPhone) return 'phone';
  return hasPhoneUi ? 'foldable' : 'desktop';
}
