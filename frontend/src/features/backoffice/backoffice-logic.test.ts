import { describe, expect, it } from 'vitest';
import { barPercent, canOpen, firstOf, periodOf, periodQuery, viewsFor } from './backoffice-logic';

describe('viewsFor and canOpen', () => {
  it('opens each view to its roles only (INSTRUMENTATION.md § 5)', () => {
    expect(viewsFor('ADMIN').map((view) => view.id)).toEqual([
      'sales',
      'stock',
      'villagers',
      'flow',
      'usage',
    ]);
    expect(viewsFor('STORE_MANAGER').map((view) => view.id)).toEqual(['sales', 'stock']);
    expect(viewsFor('DATA_STEWARD').map((view) => view.id)).toEqual(['villagers', 'flow']);
    expect(viewsFor('PRODUCT_ANALYST').map((view) => view.id)).toEqual(['usage']);
    expect(canOpen('STORE_MANAGER', 'villagers')).toBe(false);
    expect(canOpen('DATA_STEWARD', 'villagers')).toBe(true);
  });
});

describe('periodOf', () => {
  const today = new Date('2026-12-09T15:00:00.000Z');

  it('keeps a valid period of the address', () => {
    expect(periodOf('2026-11-01', '2026-12-01', today)).toEqual({
      from: '2026-11-01',
      to: '2026-12-01',
    });
  });

  it('falls back to the last 30 days, today included', () => {
    const lastMonth = { from: '2026-11-10', to: '2026-12-10' };
    expect(periodOf(undefined, undefined, today)).toEqual(lastMonth);
    expect(periodOf('2026-12-01', '2026-11-01', today)).toEqual(lastMonth);
    expect(periodOf('2026-12-01', '2026-12-01', today)).toEqual(lastMonth);
    expect(periodOf('yesterday', '2026-12-01', today)).toEqual(lastMonth);
  });

  it('is sent as instants at midnight UTC', () => {
    expect(periodQuery({ from: '2026-11-01', to: '2026-12-01' })).toBe(
      'from=2026-11-01T00%3A00%3A00.000Z&to=2026-12-01T00%3A00%3A00.000Z',
    );
  });
});

describe('barPercent', () => {
  it('scales on the largest value, never below 1 % for a value above 0', () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(1, 1000)).toBe(1);
    expect(barPercent(0, 100)).toBe(0);
    expect(barPercent(5, 0)).toBe(0);
  });
});

describe('firstOf', () => {
  it('reads the first value of a search parameter', () => {
    expect(firstOf(['a', 'b'])).toBe('a');
    expect(firstOf('a')).toBe('a');
    expect(firstOf(undefined)).toBeUndefined();
  });
});
