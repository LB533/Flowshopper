import { describe, expect, it } from 'vitest';
import { offsetOf, pageCount, pageOf, pagePath } from './place-paging';

describe('paging of a place', () => {
  it('reads the page of the section named in the URL', () => {
    const searchParams = { section: 'food-pantry', page: '3' };

    expect(pageOf(searchParams, 'food-pantry')).toBe(3);
    expect(pageOf(searchParams, 'food-bakery')).toBe(1);
  });

  it('gives the first page for anything invalid in the URL', () => {
    expect(pageOf({}, 'food-pantry')).toBe(1);
    expect(pageOf({ section: 'food-pantry', page: 'abc' }, 'food-pantry')).toBe(1);
    expect(pageOf({ section: 'food-pantry', page: '0' }, 'food-pantry')).toBe(1);
    expect(pageOf({ section: ['a', 'b'], page: '2' }, 'a')).toBe(1);
  });

  it('turns a page into an offset and a total into pages', () => {
    expect(offsetOf(1)).toBe(0);
    expect(offsetOf(3)).toBe(24);
    expect(pageCount(0)).toBe(1);
    expect(pageCount(12)).toBe(1);
    expect(pageCount(13)).toBe(2);
  });

  it('writes the address of a page, without query for the first one', () => {
    expect(pagePath('/place/market', 'food-fruits-vegetables', 1)).toBe('/place/market');
    expect(pagePath('/place/market', 'food-fruits-vegetables', 2)).toBe(
      '/place/market?section=food-fruits-vegetables&page=2',
    );
  });
});
