import { describe, expect, it } from 'vitest';
import {
  apiQuery,
  criteriaOf,
  filterCount,
  hasCriteria,
  pageCount,
  searchHref,
  type SearchCriteria,
} from './search-params';

const NOTHING: SearchCriteria = {
  q: '',
  categoryId: null,
  labels: [],
  withoutAllergens: [],
  nutriScore: [],
  inStock: false,
  sort: null,
  page: 1,
};

describe('criteriaOf', () => {
  it('reads nothing from an empty address', () => {
    expect(criteriaOf({})).toEqual(NOTHING);
    expect(hasCriteria(NOTHING)).toBe(false);
  });

  it('reads the boxes of the form, sent once each, and comma-separated lists', () => {
    const criteria = criteriaOf({
      q: '  jam ',
      labels: ['vegan', 'organic', 'vegan'],
      withoutAllergens: 'milk,gluten',
      nutriScore: ['A', 'Z', 'b'],
      inStock: 'true',
      sort: '-price',
      page: '3',
    });

    expect(criteria).toEqual({
      q: 'jam',
      categoryId: null,
      labels: ['vegan', 'organic'],
      withoutAllergens: ['milk', 'gluten'],
      nutriScore: ['A'],
      inStock: true,
      sort: '-price',
      page: 3,
    });
    expect(filterCount(criteria)).toBe(6);
  });

  it('drops what it cannot read instead of failing', () => {
    expect(criteriaOf({ sort: 'cheapest', page: 'abc', inStock: 'yes' })).toEqual(NOTHING);
    expect(criteriaOf({ page: '0' }).page).toBe(1);
    expect(criteriaOf({ q: 'x'.repeat(150) }).q).toHaveLength(100);
  });

  it('counts a search with filters only', () => {
    expect(hasCriteria(criteriaOf({ categoryId: 'food' }))).toBe(true);
  });
});

describe('apiQuery', () => {
  it('writes the lists the way the site server reads them, and the page as an offset', () => {
    const query = new URLSearchParams(
      apiQuery({ ...NOTHING, q: 'jam', labels: ['vegan', 'organic'], page: 2 }),
    );

    expect(query.get('q')).toBe('jam');
    expect(query.get('labels')).toBe('vegan,organic');
    expect(query.get('limit')).toBe('24');
    expect(query.get('offset')).toBe('24');
    expect(query.has('sort')).toBe(false);
  });
});

describe('searchHref', () => {
  it('writes only what is chosen, one parameter per box, without page 1', () => {
    expect(searchHref(NOTHING)).toBe('/search');
    expect(searchHref({ ...NOTHING, q: 'jam', labels: ['vegan', 'organic'] })).toBe(
      '/search?q=jam&labels=vegan&labels=organic',
    );
    expect(searchHref({ ...NOTHING, q: 'jam', page: 2 })).toBe('/search?q=jam&page=2');
  });

  it('gives back the same criteria once read again', () => {
    const criteria: SearchCriteria = {
      q: 'red jam',
      categoryId: 'food-pantry',
      labels: ['gluten_free'],
      withoutAllergens: ['milk', 'nuts'],
      nutriScore: ['A', 'B'],
      inStock: true,
      sort: 'unitPrice',
      page: 4,
    };
    const query = new URLSearchParams(searchHref(criteria).split('?')[1]);
    const params = Object.fromEntries(
      [...new Set(query.keys())].map((key) => [key, query.getAll(key)]),
    );

    expect(criteriaOf(params)).toEqual(criteria);
  });
});

describe('pageCount', () => {
  it('has one page at least', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(24)).toBe(1);
    expect(pageCount(25)).toBe(2);
  });
});
