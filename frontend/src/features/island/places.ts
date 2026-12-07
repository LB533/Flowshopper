// Places of the island. Positions are PERCENTAGES (0–100) of each image, measured on the validated
// images (design kit, docs/island/SPEC.md § 2):
// - desktop -> public/images/ile-desktop.png (1376×768, landscape)
// - phone   -> public/images/ile-mobile.png  (768×1376, portrait)
// hotspot = clickable area; door = point the camera aims at (the door, or the middle of the
// stall); glow = size of the door glow; label = anchor (top centre) of the floating label.

export type Percent = { x: number; y: number };

export type PlaceGeometry = {
  hotspot: { x: number; y: number; w: number; h: number };
  door: Percent;
  glow: { w: number; h: number };
  label: Percent;
};

export type Place = {
  slug: string;
  name: string;
  /** "house": the camera goes in, to a living room; "stall": open-air stall, no door. */
  kind: 'house' | 'stall';
  /** Accent of the interior (sofa, curtains, rug, painting) and dot of the phone menu. */
  accent: string;
  /** Wall colour of the interior, also the tint of the product thumbnails. */
  wall: string;
  /** false: a text-only page, without products. */
  isShop: boolean;
  intro: string;
  desktop: PlaceGeometry;
  phone: PlaceGeometry;
};

export const ISLAND_IMAGES = {
  desktop: { src: '/images/ile-desktop.png', width: 1376, height: 768 },
  phone: { src: '/images/ile-mobile.png', width: 768, height: 1376 },
} as const;

export const PLACES: Place[] = [
  {
    slug: 'new-arrivals',
    name: 'New arrivals',
    kind: 'house',
    accent: '#B5524A',
    wall: '#F6E3D3',
    isShop: true,
    intro: '[Welcome text: the latest items that arrived on the island.]',
    desktop: {
      hotspot: { x: 12.35, y: 29.95, w: 21.8, h: 28.65 },
      door: { x: 27.03, y: 53.65 },
      glow: { w: 2.62, h: 6.77 },
      label: { x: 21.8, y: 26.69 },
    },
    phone: {
      hotspot: { x: 0.0, y: 33.43, w: 27.99, h: 16.72 },
      door: { x: 20.83, y: 46.51 },
      glow: { w: 4.69, h: 3.78 },
      label: { x: 19.53, y: 32.7 },
    },
  },
  {
    slug: 'category-1',
    name: 'Category 1',
    kind: 'house',
    accent: '#4E6E9E',
    wall: '#E2E9F2',
    isShop: true,
    intro: '[Presentation of this product category.]',
    desktop: {
      hotspot: { x: 38.15, y: 0.0, w: 11.63, h: 20.18 },
      door: { x: 46.29, y: 15.89 },
      glow: { w: 2.47, h: 5.99 },
      label: { x: 43.97, y: 20.83 },
    },
    phone: {
      hotspot: { x: 33.2, y: 6.9, w: 17.58, h: 12.72 },
      door: { x: 45.83, y: 16.57 },
      glow: { w: 4.43, h: 3.49 },
      label: { x: 41.93, y: 19.99 },
    },
  },
  {
    slug: 'market',
    name: 'The market',
    kind: 'stall',
    accent: '#5F9C94',
    wall: '#E5F0EC',
    isShop: true,
    intro: '[The deals of the moment, up to [X]% off.]',
    desktop: {
      hotspot: { x: 59.23, y: 18.88, w: 9.81, h: 18.88 },
      door: { x: 63.95, y: 28.39 },
      glow: { w: 5.09, h: 7.81 },
      label: { x: 64.1, y: 15.62 },
    },
    phone: {
      hotspot: { x: 28.65, y: 71.58, w: 20.83, h: 11.63 },
      door: { x: 39.71, y: 77.03 },
      glow: { w: 9.11, h: 4.36 },
      label: { x: 39.06, y: 70.13 },
    },
  },
  {
    slug: 'category-2',
    name: 'Category 2',
    kind: 'house',
    accent: '#C9962F',
    wall: '#F7EBCF',
    isShop: true,
    intro: '[Presentation of this second category.]',
    desktop: {
      hotspot: { x: 52.33, y: 37.11, w: 14.17, h: 29.3 },
      door: { x: 62.35, y: 60.55 },
      glow: { w: 2.62, h: 8.07 },
      label: { x: 59.23, y: 34.51 },
    },
    phone: {
      hotspot: { x: 53.12, y: 38.52, w: 22.14, h: 15.99 },
      door: { x: 68.36, y: 50.87 },
      glow: { w: 4.69, h: 4.07 },
      label: { x: 63.8, y: 37.79 },
    },
  },
  {
    slug: 'our-story',
    name: 'Our story',
    kind: 'house',
    accent: '#B98236',
    wall: '#F5E8D2',
    isShop: false,
    intro:
      '[Tell here who you are, why you created the store and what makes it unique. Add a contact link.]',
    desktop: {
      hotspot: { x: 71.58, y: 11.07, w: 14.53, h: 23.44 },
      door: { x: 76.82, y: 28.39 },
      glow: { w: 2.47, h: 6.77 },
      label: { x: 79.22, y: 8.07 },
    },
    phone: {
      hotspot: { x: 78.12, y: 18.9, w: 20.57, h: 13.08 },
      door: { x: 85.29, y: 28.71 },
      glow: { w: 4.43, h: 3.63 },
      label: { x: 80.73, y: 18.17 },
    },
  },
];

/** The place with this slug, or undefined for an unknown slug. */
export function findPlace(slug: string | null | undefined): Place | undefined {
  return PLACES.find((place) => place.slug === slug);
}

/** Address of a place: `/place/<slug>` (the island itself is `/`). */
export function placePath(slug: string): string {
  return `/place/${slug}`;
}

/** The slug in a `/place/<slug>` pathname, or null for any other page (the island). */
export function slugFromPathname(pathname: string): string | null {
  const match = /^\/place\/([^/]+)\/?$/.exec(pathname);
  return match && findPlace(match[1]) ? match[1] : null;
}
