// Camera of the island (docs/island/SPEC.md § 6): a `translate() scale()` with origin 0 0 on the
// island box, aiming the place's door at the centre of the screen. Pure functions, unit tested.

import { isOpenAir, type IslandVariant, type Percent, type Place } from './places';

// Which image the screen gets, by its width / height ratio (SPEC § 3): the same choice as
// `pickVariant()`, as media queries, so the CSS shows the right image before the JavaScript loads.
// The limits are halfway (on a log scale) between the image ratios: √(0.558 × 0.806) ≈ 0.6705
// between the phone and the foldable, √(0.806 × 1.792) ≈ 1.2014 between the foldable and the
// desktop. The phone query is inside the other one: a screen matching both gets the phone image.
// Same values as the `phone:` and `phone-image:` Tailwind variants (globals.css).

/** Phone and foldable images, which have the phone interface (SPEC § 5). */
export const PHONE_UI_QUERY = '(max-aspect-ratio: 12014/10000)';
/** Phone image: tall screens. */
export const PHONE_IMAGE_QUERY = '(max-aspect-ratio: 6705/10000)';

/** The interface: the foldable has the phone interface with its own image (SPEC § 5). */
export type Device = 'desktop' | 'phone';

/** The interface of an image. */
export function deviceOf(variant: IslandVariant): Device {
  return variant === 'desktop' ? 'desktop' : 'phone';
}

/**
 * Steps of an entrance. "zoom": closer to the door; "door": the door lights up; "enter": the
 * camera goes in under a veil; "inside": the interior is shown.
 */
export type Phase = 'idle' | 'zoom' | 'door' | 'enter' | 'inside';

// [scale while zooming, scale when going in], per device and kind of place.
// The campfire moves like the market (SPEC § 6).
const SCALES: Record<Device, Record<Place['kind'], [number, number]>> = {
  desktop: { house: [5, 18], stall: [3, 5], campfire: [3, 5] },
  phone: { house: [4.5, 15], stall: [2.4, 3.6], campfire: [2.4, 3.6] },
};

/** Scale of the camera for this step; the foldable uses the phone scales (SPEC § 6). */
export function cameraScale(kind: Place['kind'], variant: IslandVariant, phase: Phase): number {
  if (phase === 'idle') return 1;
  const [zoom, enter] = SCALES[deviceOf(variant)][kind];
  // The market has no "door" step: it goes from "zoom" straight to "enter".
  return phase === 'zoom' || phase === 'door' ? zoom : enter;
}

/**
 * CSS transform that puts `door` (in % of the box) at the centre of the box, which is also the
 * centre of the screen since the box is centred. With origin 0 0, a point p goes to
 * t + s·p; translate percentages are of the box itself, so t = 50 % − s·door.
 */
export function cameraTransform(door: Percent, scale: number): string {
  if (scale === 1) return 'translate(0%, 0%) scale(1)';
  const tx = round(50 - door.x * scale);
  const ty = round(50 - door.y * scale);
  return `translate(${tx}%, ${ty}%) scale(${scale})`;
}

/** Going in is fast and accelerating; every other move (zoom, exit) uses the camera curve. */
export function cameraTransition(phase: Phase): string {
  return phase === 'enter'
    ? 'transform 700ms ease-in'
    : 'transform 1100ms cubic-bezier(.65,0,.35,1)';
}

// Delay before each next step, from the start of the current one. Houses: door at 1150 ms,
// going in at 1900 ms, inside at 2600 ms. Market: going in at 1100 ms, inside at 1700 ms.
const HOUSE_STEPS: Partial<Record<Phase, [Phase, number]>> = {
  zoom: ['door', 1150],
  door: ['enter', 750],
  enter: ['inside', 700],
};
const STALL_STEPS: Partial<Record<Phase, [Phase, number]>> = {
  zoom: ['enter', 1100],
  enter: ['inside', 600],
};

/** The step after `phase` and how long to wait for it, or null when there is none. */
export function nextStep(
  kind: Place['kind'],
  phase: Phase,
): { phase: Phase; delayMs: number } | null {
  // Open-air places (market, campfire) have no door step.
  const step = (isOpenAir(kind) ? STALL_STEPS : HOUSE_STEPS)[phase];
  return step ? { phase: step[0], delayMs: step[1] } : null;
}

/** Whether the door glow is lit (houses only, from the "door" step on). */
export function isDoorLit(kind: Place['kind'], phase: Phase): boolean {
  return kind === 'house' && (phase === 'door' || phase === 'enter' || phase === 'inside');
}

// Keeps the transform strings short and stable (no 0.30000000000000004).
function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
