import { describe, expect, it } from 'vitest';
import { comparePath, parseIds, toggleId } from './compare-logic';

describe('toggleId', () => {
  it('adds a product, takes it out on a second click, and refuses a fourth one', () => {
    expect(toggleId([], 'A')).toEqual({ ids: ['A'], isRefused: false });
    expect(toggleId(['A', 'B'], 'A')).toEqual({ ids: ['B'], isRefused: false });
    expect(toggleId(['A', 'B', 'C'], 'D')).toEqual({ ids: ['A', 'B', 'C'], isRefused: true });
  });
});

describe('parseIds and comparePath', () => {
  it('keeps each product once, 3 at most, and gives the address back', () => {
    expect(parseIds('A, B,,A,C,D')).toEqual(['A', 'B', 'C']);
    expect(parseIds(undefined)).toEqual([]);
    expect(parseIds(['A', 'B'])).toEqual(['A', 'B']);
    expect(comparePath(['A', 'B c'])).toBe('/compare?ids=A,B%20c');
  });
});
