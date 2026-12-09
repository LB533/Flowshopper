'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { InteriorView } from '@/features/interior/interior-view';
import { cameraScale, cameraTransform, cameraTransition, nextStep, type Phase } from './camera';
import { IslandBar, IslandHint, WhereToBar } from './island-bar';
import { IslandStage, hotspotId } from './island-stage';
import { findPlace, placePath, slugFromPathname, type Place } from './places';
import { useIslandVariant, usePrefersReducedMotion } from './use-media-query';

type Scene = {
  phase: Phase;
  /** Place being entered or open; kept while leaving so the camera can come back from it. */
  slug: string | null;
  /** true after a click (fade in, focus); false when opened by the URL (direct link, Forward). */
  isEntering: boolean;
};

// Colour of the veil while going in: warm for a house, light for the market, orange for the
// campfire (SPEC § 6, step 3).
const VEIL_CLASS: Record<Place['kind'], string> = {
  house: 'bg-island-veil-warm',
  stall: 'bg-island-veil-light',
  campfire: 'bg-island-veil-fire',
};

const ISLAND: Scene = { phase: 'idle', slug: null, isEntering: false };

/**
 * The whole home page: the island, the camera that enters a place, and the interior. The open
 * place is in the URL (`/place/<slug>`): Back leaves it, a direct link opens it without animation.
 */
type IslandExperienceProps = {
  /** What the page of the URL renders: the products of the open place, nothing on the island. */
  children: ReactNode;
  /** The account button of the island bar, read on the server ("Log in" or "Account"). */
  account: ReactNode;
  /** Shown over the island only, never in a place: "Don't forget…" (#39). */
  extras?: ReactNode;
};

export function IslandExperience({ children, account, extras }: IslandExperienceProps) {
  const router = useRouter();
  const urlSlug = slugFromPathname(usePathname());
  // Desktop, phone or foldable image: changes live when a phone is folded or unfolded.
  const variant = useIslandVariant();
  const prefersReducedMotion = usePrefersReducedMotion();

  // A direct link to a place opens it at once, already rendered on the server.
  const [scene, setScene] = useState<Scene>(() =>
    urlSlug ? { phase: 'inside', slug: urlSlug, isEntering: false } : ISLAND,
  );
  // The URL seen at the last render: a change made by Back/Forward is handled below.
  const [seenUrlSlug, setSeenUrlSlug] = useState(urlSlug);
  // Whether the open place was entered from the island in this tab (then Leave = Back).
  const enteredFromIsland = useRef(false);
  // Hotspot to give the focus back to when the island shows again.
  const returnFocusTo = useRef<string | null>(null);

  if (urlSlug !== seenUrlSlug) {
    // The URL changed without our buttons (Back, Forward): follow it. Adjusting the state while
    // rendering is React's pattern for "state that depends on a changing value".
    setSeenUrlSlug(urlSlug);
    if (urlSlug === null && scene.phase !== 'idle') {
      setScene({ ...scene, phase: 'idle' });
    } else if (urlSlug !== null && (urlSlug !== scene.slug || scene.phase === 'idle')) {
      setScene({ phase: 'inside', slug: urlSlug, isEntering: false });
    }
  }

  const place = findPlace(scene.slug) ?? null;

  // Runs the steps of the entrance one after the other (zoom → door → enter → inside). Leaving
  // changes the phase, which clears the pending step: the timers are cancelled (SPEC § 6).
  useEffect(() => {
    if (!place) return;
    const step = nextStep(place.kind, scene.phase);
    if (!step) return;
    const timer = window.setTimeout(
      () => setScene((current) => ({ ...current, phase: step.phase })),
      step.delayMs,
    );
    return () => window.clearTimeout(timer);
  }, [place, scene.phase]);

  // Back on the island: the focus returns to the place that was open.
  useEffect(() => {
    if (scene.phase !== 'idle' || !returnFocusTo.current) return;
    document.getElementById(returnFocusTo.current)?.focus({ preventScroll: true });
    returnFocusTo.current = null;
  }, [scene.phase]);

  function enter(slug: string) {
    if (scene.phase !== 'idle') return;
    enteredFromIsland.current = true;
    // Reduced motion: no zoom, the interior fades in at once (SPEC § 6).
    setScene({ phase: prefersReducedMotion ? 'inside' : 'zoom', slug, isEntering: true });
    router.push(placePath(slug), { scroll: false });
  }

  function exit() {
    if (scene.slug) returnFocusTo.current = hotspotId(scene.slug, variant);
    // The camera goes back to scale 1 with the zoom curve, the island interface comes back.
    setScene({ ...scene, phase: 'idle' });
    if (enteredFromIsland.current) {
      // Same as the browser's Back button: no extra history entry.
      router.back();
    } else {
      router.push('/', { scroll: false });
    }
    enteredFromIsland.current = false;
  }

  const scale = place ? cameraScale(place.kind, variant, scene.phase) : 1;
  const camera = {
    // Aims at the door on the image shown now, so it stays right if the phone is unfolded.
    transform: cameraTransform(place?.[variant].door ?? { x: 0, y: 0 }, scale),
    transition: cameraTransition(scene.phase),
  };
  const isIdle = scene.phase === 'idle';

  return (
    <main
      id="main"
      tabIndex={-1}
      className="relative h-dvh w-full overflow-hidden bg-island-sea text-island-ink"
    >
      <IslandStage target={place} phase={scene.phase} camera={camera} onEnter={enter} />

      {/* Veil while going in, coloured by the kind of place (VEIL_CLASS). */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-600 ${
          place ? VEIL_CLASS[place.kind] : ''
        } ${scene.phase === 'enter' ? 'opacity-100' : 'opacity-0'}`}
      />

      {isIdle && (
        <>
          <IslandBar onEnter={enter} account={account} />
          <IslandHint />
          <WhereToBar onEnter={enter} />
          {extras}
        </>
      )}

      {scene.phase === 'inside' && place && (
        <InteriorView
          key={place.slug}
          place={place}
          variant={variant}
          isMotionReduced={prefersReducedMotion}
          products={children}
          isEntering={scene.isEntering}
          onExit={exit}
        />
      )}
    </main>
  );
}
