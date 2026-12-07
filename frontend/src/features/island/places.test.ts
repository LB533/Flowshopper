import { describe, expect, it } from 'vitest';
import { PLACES, placeOfCategory } from './places';

// The categories that hold products in the seeded catalog (Data/flowshopper_catalog.csv), with the
// ids the site server gives them.
const CATALOG_CATEGORIES = [
  'baby',
  'beverages-juices-smoothies',
  'beverages-water-soft-drinks',
  'food-bakery',
  'food-dairy-eggs',
  'food-frozen',
  'food-fruits-vegetables',
  'food-meat-fish',
  'food-pantry',
  'food-snacks-sweets',
  'household-cleaning',
  'household-paper-kitchen',
  'personal-care-hair-body',
  'personal-care-hygiene',
  'personal-care-oral-care',
  'pet',
];

describe('categories of the places', () => {
  it.each(CATALOG_CATEGORIES)('shows %s in exactly one place', (categoryId) => {
    const places = PLACES.filter((place) => placeOfCategory(categoryId)?.slug === place.slug);

    expect(places).toHaveLength(1);
  });

  it('shows the fruits and vegetables at the market', () => {
    expect(placeOfCategory('food-fruits-vegetables')?.slug).toBe('market');
  });

  it('finds the place of a subcategory through its parent', () => {
    expect(placeOfCategory('beverages-juices-smoothies')?.slug).toBe('category-3');
  });

  it('does not take a category for another one that starts the same', () => {
    expect(placeOfCategory('pets-and-more')).toBeUndefined();
  });

  it('gives categories to every shop and none to the other places', () => {
    for (const place of PLACES) {
      expect(place.categoryIds.length > 0).toBe(place.isShop);
    }
  });
});
