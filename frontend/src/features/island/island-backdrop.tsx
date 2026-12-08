import { getImageProps } from 'next/image';
import { PHONE_IMAGE_QUERY, PHONE_UI_QUERY } from './camera';
import { ISLAND_IMAGES } from './places';

// The image of the screen's shape, like the island itself (SPEC § 3). Decorative here: alt="".
const common = { alt: '', sizes: '100vw' } as const;
const {
  props: { srcSet: phoneSrcSet },
} = getImageProps({ ...common, ...ISLAND_IMAGES.phone });
const {
  props: { srcSet: foldableSrcSet },
} = getImageProps({ ...common, ...ISLAND_IMAGES.foldable });
const { props: desktopImage } = getImageProps({ ...common, ...ISLAND_IMAGES.desktop });

/**
 * The island, blurred, behind a page of the store that is not on the island (the cart, #107):
 * the customer stays on the island. Fixed, so it does not scroll with the page.
 */
export function IslandBackdrop() {
  return (
    <picture>
      <source media={PHONE_IMAGE_QUERY} srcSet={phoneSrcSet} />
      <source media={PHONE_UI_QUERY} srcSet={foldableSrcSet} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- the empty alt is in desktopImage */}
      <img {...desktopImage} className="fixed inset-0 size-full scale-105 object-cover blur-sm" />
    </picture>
  );
}
