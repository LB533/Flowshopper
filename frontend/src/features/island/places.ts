// Places of the island. Positions are PERCENTAGES (0–100) of each image, measured on the validated
// images (design kit, docs/island/SPEC.md § 2):
// - desktop  -> public/images/ile-desktop.png (1376×768, landscape)
// - phone    -> public/images/ile-mobile.png  (768×1376, portrait)
// - foldable -> public/images/ile-pliant.png  (928×1152, almost square: open foldable phone,
//               tablet in portrait)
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
  /**
   * "house": the camera goes in, to a living room. "stall" (the market) and "campfire" (on the
   * beach) are open-air places: no door, no interior, their own scenery.
   */
  kind: 'house' | 'stall' | 'campfire';
  /** Accent of the interior (sofa, curtains, rug, painting) and dot of the phone menu. */
  accent: string;
  /** Wall colour of the interior, also the tint of the product thumbnails. */
  wall: string;
  /** false: a text-only page, without products. */
  isShop: boolean;
  /**
   * Catalog categories shown in the place, one section each, in this order (a category includes
   * its subcategories). Ids of the site server (`GET /products/filters`); chosen by theme so that
   * the scenery fits: fruit crates at the market, snacks and drinks by the fire.
   */
  categoryIds: string[];
  intro: string;
  desktop: PlaceGeometry;
  phone: PlaceGeometry;
  foldable: PlaceGeometry;
};

export const ISLAND_IMAGES = {
  desktop: { src: '/images/ile-desktop.png', width: 1376, height: 768 },
  phone: { src: '/images/ile-mobile.png', width: 768, height: 1376 },
  foldable: { src: '/images/ile-pliant.png', width: 928, height: 1152 },
} as const;

/** One of the 3 images of the island, with its own positions in each place. */
export type IslandVariant = keyof typeof ISLAND_IMAGES;

/**
 * The image whose ratio is the closest to the screen's (the least cropping, SPEC § 3). The CSS
 * makes the same choice with the media queries of `camera.ts`; a unit test keeps them in step.
 */
export function pickVariant(viewportWidth: number, viewportHeight: number): IslandVariant {
  const ratio = viewportWidth / viewportHeight;
  let best: IslandVariant = 'desktop';
  let bestDistance = Infinity;
  for (const variant of Object.keys(ISLAND_IMAGES) as IslandVariant[]) {
    const image = ISLAND_IMAGES[variant];
    // Distance on a log scale: 2× too wide counts the same as 2× too tall.
    const distance = Math.abs(Math.log(ratio / (image.width / image.height)));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = variant;
    }
  }
  return best;
}

export const PLACES: Place[] = [
  {
    slug: 'new-arrivals',
    name: 'Cradle & Paw',
    kind: 'house',
    accent: '#B5524A',
    wall: '#F6E3D3',
    isShop: true,
    categoryIds: ['baby', 'pet'],
    intro:
      'Everything for the little ones of the island, with or without fur: baby care and pet supplies.',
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
    foldable: {
      hotspot: { x: 3.23, y: 34.29, w: 24.25, h: 21.27 },
      door: { x: 21.77, y: 50.78 },
      glow: { w: 4.31, h: 4.86 },
      label: { x: 15.09, y: 32.81 },
    },
  },
  {
    slug: 'category-1',
    name: 'The Pantry House',
    kind: 'house',
    accent: '#4E6E9E',
    wall: '#E2E9F2',
    isShop: true,
    categoryIds: ['food-bakery', 'food-dairy-eggs', 'food-frozen', 'food-meat-fish', 'food-pantry'],
    intro:
      'Bread, dairy, eggs, meat, fish, frozen food and the cupboard basics, for every meal of the week.',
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
    foldable: {
      hotspot: { x: 35.56, y: 12.15, w: 14.55, h: 14.76 },
      door: { x: 45.8, y: 23.44 },
      glow: { w: 3.66, h: 4.17 },
      label: { x: 43.1, y: 10.76 },
    },
  },
  {
    slug: 'market',
    name: 'Orchard Market',
    kind: 'stall',
    accent: '#5F9C94',
    wall: '#E5F0EC',
    isShop: true,
    categoryIds: ['food-fruits-vegetables'],
    intro: 'Fruit and vegetables, laid out on the market stall.',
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
    foldable: {
      hotspot: { x: 61.64, y: 25.61, w: 13.79, h: 13.45 },
      door: { x: 67.89, y: 33.42 },
      glow: { w: 7.54, h: 5.21 },
      label: { x: 68.53, y: 24.13 },
    },
  },
  {
    slug: 'category-2',
    name: 'Driftwood Home',
    kind: 'house',
    accent: '#C9962F',
    wall: '#F7EBCF',
    isShop: true,
    categoryIds: ['household', 'personal-care'],
    intro:
      'Cleaning, household and personal care: what keeps the houses and their villagers in good shape.',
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
    foldable: {
      hotspot: { x: 53.02, y: 40.8, w: 18.32, h: 19.1 },
      door: { x: 65.95, y: 56.86 },
      glow: { w: 3.88, h: 5.03 },
      label: { x: 62.18, y: 39.41 },
    },
  },
  {
    slug: 'category-3',
    name: 'Ember Campfire',
    kind: 'campfire',
    accent: '#C8643B',
    wall: '#F6E1CF',
    isShop: true,
    categoryIds: ['food-snacks-sweets', 'beverages'],
    intro: 'Snacks, sweets and drinks, to share by the fire at sunset.',
    desktop: {
      hotspot: { x: 59.59, y: 68.36, w: 15.26, h: 20.18 },
      door: { x: 67.59, y: 82.68 },
      glow: { w: 6.25, h: 7.94 },
      label: { x: 67.22, y: 65.76 },
    },
    phone: {
      hotspot: { x: 62.5, y: 60.32, w: 29.95, h: 13.08 },
      door: { x: 77.86, y: 69.77 },
      glow: { w: 11.2, h: 4.43 },
      label: { x: 77.47, y: 59.01 },
    },
    foldable: {
      hotspot: { x: 47.41, y: 72.92, w: 23.71, h: 13.89 },
      door: { x: 59.27, y: 83.33 },
      glow: { w: 9.27, h: 5.3 },
      label: { x: 59.27, y: 71.35 },
    },
  },
  {
    slug: 'our-story',
    name: 'Our story',
    kind: 'house',
    accent: '#B98236',
    wall: '#F5E8D2',
    isShop: false,
    categoryIds: [],
    intro:
      "Nook's Island is the island's online store, built by a team of students: food, home and care in one place, with suggestions that never show what you cannot eat. Prices are in bells.",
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
    foldable: {
      hotspot: { x: 77.37, y: 19.97, w: 18.32, h: 17.36 },
      door: { x: 83.84, y: 32.55 },
      glow: { w: 3.88, h: 4.51 },
      label: { x: 86.53, y: 18.58 },
    },
  },
];

/** Whether the place is in the open air (market, campfire): no door, the camera does not go in. */
export function isOpenAir(kind: Place['kind']): boolean {
  return kind !== 'house';
}

/**
 * The place that shows this catalog category, or undefined. The site server builds the id of a
 * subcategory from its parent's (`food` → `food-pantry`), so a place showing `beverages` also
 * shows `beverages-juices-smoothies`.
 */
export function placeOfCategory(categoryId: string): Place | undefined {
  return PLACES.find((place) =>
    place.categoryIds.some((id) => categoryId === id || categoryId.startsWith(`${id}-`)),
  );
}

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
