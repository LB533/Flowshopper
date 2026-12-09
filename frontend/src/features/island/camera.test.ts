import { describe, expect, it } from 'vitest';
import {
  PHONE_IMAGE_QUERY,
  PHONE_UI_QUERY,
  cameraScale,
  cameraTransform,
  isDoorLit,
  nextStep,
} from './camera';
import { PLACES, pickVariant } from './places';

// Where a point of the box (in %) lands after the transform, in % of the box.
function project(transform: string, point: { x: number; y: number }) {
  const match = /translate\((-?[\d.]+)%, (-?[\d.]+)%\) scale\(([\d.]+)\)/.exec(transform);
  if (!match) throw new Error(`unexpected transform ${transform}`);
  const [tx, ty, s] = match.slice(1).map(Number);
  return { x: tx + s * point.x, y: ty + s * point.y };
}

describe('camera', () => {
  it.each(
    PLACES.flatMap((place) =>
      (['desktop', 'phone', 'foldable'] as const).map(
        (device) => [place.slug, device, place[device].door] as const,
      ),
    ),
  )('aims the door of %s at the centre of the screen (%s)', (_slug, _device, door) => {
    const lands = project(cameraTransform(door, 5), door);

    expect(lands.x).toBeCloseTo(50, 2);
    expect(lands.y).toBeCloseTo(50, 2);
  });

  it('uses the SPEC scales for houses and for the market', () => {
    expect(cameraScale('house', 'desktop', 'zoom')).toBe(5);
    expect(cameraScale('house', 'desktop', 'door')).toBe(5);
    expect(cameraScale('house', 'desktop', 'enter')).toBe(18);
    expect(cameraScale('stall', 'desktop', 'zoom')).toBe(3);
    expect(cameraScale('stall', 'desktop', 'enter')).toBe(5);
    expect(cameraScale('house', 'phone', 'zoom')).toBe(4.5);
    expect(cameraScale('house', 'phone', 'enter')).toBe(15);
    expect(cameraScale('stall', 'phone', 'zoom')).toBe(2.4);
    expect(cameraScale('stall', 'phone', 'enter')).toBe(3.6);
    // The foldable uses the phone scales.
    expect(cameraScale('house', 'foldable', 'enter')).toBe(15);
    expect(cameraScale('stall', 'foldable', 'zoom')).toBe(2.4);
    // The campfire moves like the market.
    expect(cameraScale('campfire', 'desktop', 'zoom')).toBe(3);
    expect(cameraScale('campfire', 'desktop', 'enter')).toBe(5);
    expect(cameraScale('campfire', 'phone', 'enter')).toBe(3.6);
    expect(cameraScale('house', 'desktop', 'idle')).toBe(1);
  });

  it('goes back to no transform at scale 1', () => {
    expect(cameraTransform({ x: 30, y: 40 }, 1)).toBe('translate(0%, 0%) scale(1)');
  });

  it('times a house at 1150, 1900 and 2600 ms, the market at 1100 and 1700 ms', () => {
    const house = [
      nextStep('house', 'zoom'),
      nextStep('house', 'door'),
      nextStep('house', 'enter'),
    ];
    const stall = [nextStep('stall', 'zoom'), nextStep('stall', 'enter')];

    expect(house.map((step) => step?.phase)).toEqual(['door', 'enter', 'inside']);
    expect(house.reduce((total, step) => total + (step?.delayMs ?? 0), 0)).toBe(2600);
    expect(stall.map((step) => step?.phase)).toEqual(['enter', 'inside']);
    expect(stall.reduce((total, step) => total + (step?.delayMs ?? 0), 0)).toBe(1700);
    expect(nextStep('house', 'inside')).toBeNull();
    expect(nextStep('campfire', 'zoom')).toEqual(nextStep('stall', 'zoom'));
  });

  it('lights the door of houses only', () => {
    expect(isDoorLit('house', 'zoom')).toBe(false);
    expect(isDoorLit('house', 'door')).toBe(true);
    expect(isDoorLit('stall', 'enter')).toBe(false);
    expect(isDoorLit('campfire', 'enter')).toBe(false);
  });

  it('picks the image of the closest ratio, like the CSS media queries', () => {
    // The limit (width / height) written in a `(max-aspect-ratio: a/b)` query.
    const limit = (query: string) => {
      const match = /max-aspect-ratio: (\d+)\/(\d+)/.exec(query);
      if (!match) throw new Error(`no ratio in ${query}`);
      return Number(match[1]) / Number(match[2]);
    };
    const phoneLimit = limit(PHONE_IMAGE_QUERY);
    const foldableLimit = limit(PHONE_UI_QUERY);

    // Just inside and just outside each limit of the CSS, pickVariant() makes the same choice.
    expect(pickVariant(phoneLimit * 1000 - 1, 1000)).toBe('phone');
    expect(pickVariant(phoneLimit * 1000 + 1, 1000)).toBe('foldable');
    expect(pickVariant(foldableLimit * 1000 - 1, 1000)).toBe('foldable');
    expect(pickVariant(foldableLimit * 1000 + 1, 1000)).toBe('desktop');
    // The screens of the mockups.
    expect(pickVariant(1440, 804)).toBe('desktop');
    expect(pickVariant(390, 844)).toBe('phone');
    expect(pickVariant(673, 841)).toBe('foldable');
  });
});
