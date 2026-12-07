'use client';

import { getImageProps } from 'next/image';
import type { CSSProperties } from 'react';
import { PHONE_IMAGE_QUERY, PHONE_UI_QUERY, isDoorLit, type Phase } from './camera';
import { ISLAND_IMAGES, PLACES, isOpenAir, type IslandVariant, type Place } from './places';

const ALT =
  'Illustrated island of the store, with its houses, its market and its inhabitants. Each house is a section of the store.';

// Art direction (one image per screen ratio, SPEC § 3): the browser downloads only the image of
// its <source>, so a phone never loads the landscape image, and it switches image live when a
// phone is folded or unfolded. Eager and high priority: it is the page.
const common = { alt: ALT, sizes: '100vw', loading: 'eager', fetchPriority: 'high' } as const;
const {
  props: { srcSet: phoneSrcSet },
} = getImageProps({ ...common, ...ISLAND_IMAGES.phone });
const {
  props: { srcSet: foldableSrcSet },
} = getImageProps({ ...common, ...ISLAND_IMAGES.foldable });
const { props: desktopImage } = getImageProps({ ...common, ...ISLAND_IMAGES.desktop });

type IslandStageProps = {
  /** The place being entered, or null on the island. */
  target: Place | null;
  phase: Phase;
  /** Camera transform and transition of the island box. */
  camera: { transform: string; transition: string };
  onEnter: (slug: string) => void;
};

/** Id of a hotspot, used to give the focus back to it when leaving a place. */
export function hotspotId(slug: string, variant: IslandVariant): string {
  return `hotspot-${variant}-${slug}`;
}

// CSS that shows the set of places of the current image only (variants in globals.css).
const LAYOUT_CLASS: Record<IslandVariant, string> = {
  desktop: 'phone:hidden',
  foldable: 'hidden phone:block phone-image:hidden',
  phone: 'hidden phone-image:block',
};

/**
 * The island: a box at the image ratio that covers the screen (`island-cover`), holding the
 * image, the clickable places, their labels and the door glows, all positioned in % of the image.
 */
export function IslandStage({ target, phase, camera, onEnter }: IslandStageProps) {
  const isIdle = phase === 'idle';

  return (
    // Not reachable while the camera moves or a place is open (`inert`).
    <div inert={!isIdle} className="absolute inset-0 overflow-hidden">
      <div className="absolute top-1/2 left-1/2 island-cover -translate-x-1/2 -translate-y-1/2">
        <div
          className="absolute inset-0 origin-top-left will-change-transform"
          style={{ transform: camera.transform, transition: camera.transition }}
        >
          <picture>
            {/* The first matching source wins: the phone query is inside the foldable one. */}
            <source media={PHONE_IMAGE_QUERY} srcSet={phoneSrcSet} />
            <source media={PHONE_UI_QUERY} srcSet={foldableSrcSet} />
            {/* eslint-disable-next-line jsx-a11y/alt-text -- the alt is in desktopImage */}
            <img {...desktopImage} className="absolute inset-0 block size-full" />
          </picture>

          {(['desktop', 'foldable', 'phone'] as const).map((layout) => (
            // One set of places per image; CSS shows the set of the current image.
            <div key={layout} className={LAYOUT_CLASS[layout]}>
              {PLACES.map((place) => (
                <PlaceSpot
                  key={place.slug}
                  place={place}
                  layout={layout}
                  isIdle={isIdle}
                  isDoorLit={target?.slug === place.slug && isDoorLit(place.kind, phase)}
                  onEnter={onEnter}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type PlaceSpotProps = {
  place: Place;
  layout: IslandVariant;
  isIdle: boolean;
  isDoorLit: boolean;
  onEnter: (slug: string) => void;
};

/** One place on the island: its door glow, its clickable area and its floating label. */
function PlaceSpot({ place, layout, isIdle, isDoorLit, onEnter }: PlaceSpotProps) {
  const { hotspot, door, glow, label } = place[layout];

  return (
    <>
      {/* Warm light in the door (houses only), lit by the camera (SPEC § 6, step 2). */}
      {place.kind === 'house' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute island-door-glow transition-opacity duration-700 ${isDoorLit ? 'opacity-100' : 'opacity-0'}`}
          style={percentBox(door.x - glow.w / 2, door.y - glow.h / 2, glow.w, glow.h)}
        />
      )}

      <button
        type="button"
        id={hotspotId(place.slug, layout)}
        onClick={() => onEnter(place.slug)}
        // One goes *to* an open-air place, *into* a house.
        aria-label={isOpenAir(place.kind) ? `Go to ${place.name}` : `Enter ${place.name}`}
        className="group absolute cursor-pointer rounded-3xl"
        style={percentBox(hotspot.x, hotspot.y, hotspot.w, hotspot.h)}
      >
        {/* Soft light under the place on hover and keyboard focus. */}
        <span className="absolute inset-0 island-hover-glow opacity-0 transition-opacity duration-250 group-hover:opacity-100 group-focus-visible:opacity-100" />
      </button>

      {/* Floating label; hidden from screen readers, the button already has the name. */}
      {isIdle && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -translate-x-1/2 animate-island-bob rounded-island-button px-3 py-1 font-display text-island-label font-medium whitespace-nowrap text-island-ink island-glass phone:rounded-lg phone:px-2.25 phone:text-island-caption"
          style={{ left: `${label.x}%`, top: `${label.y}%` }}
        >
          {place.name}
        </span>
      )}
    </>
  );
}

// Absolute box in % of the island image.
function percentBox(x: number, y: number, width: number, height: number): CSSProperties {
  return { left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` };
}
